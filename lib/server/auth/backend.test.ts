import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./config", () => ({ getBackendConfig: () => ({ backendUrl: "https://backend.example", authIssuerSecret: "secret" }) }));
import { BackendAuthError, cancelBackendChallenge, createBackendChallenge, issueBackendToken, publicAuthError } from "./backend";
const id = "123e4567-e89b-42d3-a456-426614174000";
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
describe("backend auth contract", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("registers a leading-zero OTP and forwards the issuer secret", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply({ challengeId: id, reservationId: id, window: "123" })); vi.stubGlobal("fetch", fetchMock);
    await expect(createBackendChallenge("admin@example.com", "000123", id)).resolves.toEqual({ challengeId: id, reservationId: id, window: "123" });
    expect(fetchMock).toHaveBeenCalledWith("https://backend.example/auth/challenge", expect.objectContaining({
      body: JSON.stringify({ email: "admin@example.com", otp: "000123" }),
      headers: expect.objectContaining({ "X-Auth-Issuer-Secret": "secret" }),
    }));
    expect(fetchMock.mock.calls[0][1].headers["X-Request-ID"]).toBe(id);
  });
  it("passes challenge ID on resend and login", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply({ challengeId: id, reservationId: id, window: "123" })).mockResolvedValueOnce(reply({ token: "jwt" })); vi.stubGlobal("fetch", fetchMock);
    await createBackendChallenge("admin@example.com", "123456", id, id);
    await expect(issueBackendToken("admin@example.com", id, "123456", id)).resolves.toBe("jwt");
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ email: "admin@example.com", otp: "123456", challengeId: id }));
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ email: "admin@example.com", challengeId: id, otp: "123456" }));
  });
  it("cancels a challenge", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply({ cancelled: true })); vi.stubGlobal("fetch", fetchMock);
    await cancelBackendChallenge("admin@example.com", { challengeId: id, reservationId: id, window: "123" }, id);
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ email: "admin@example.com", challengeId: id, reservationId: id, window: "123" }));
  });
  it("retries only the same cancellation receipt after a connection loss", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("connection closed")).mockResolvedValueOnce(reply({ cancelled: true }));
    vi.stubGlobal("fetch", fetchMock);
    await cancelBackendChallenge("admin@example.com", { challengeId: id, reservationId: id, window: "123" }, id);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [[firstUrl, first], [secondUrl, second]] = fetchMock.mock.calls;
    expect(firstUrl).toBe(secondUrl);
    expect(first).toEqual({ ...second, signal: expect.any(AbortSignal) });
  });
  it("keeps unfamiliar 429s distinct and rejects unsafe error fields", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("<html>limited</html>", { status: 429 }))
      .mockResolvedValueOnce(reply({ code: "secret-value", message: "internal stack" }, 429))
      .mockResolvedValueOnce(reply({ code: "OTP_SEND_LIMIT_EXCEEDED" }, 503)));
    for (const expected of ["AUTH_UPSTREAM_RATE_LIMITED", "AUTH_UPSTREAM_RATE_LIMITED", "AUTH_SERVICE_UNAVAILABLE"]) {
      const result = await createBackendChallenge("a@b.com", "123456", id).catch(publicAuthError);
      expect(result).toEqual([expect.any(Number), expected, expect.any(BackendAuthError), ...(expected === "AUTH_SERVICE_UNAVAILABLE" ? [] : [undefined])]);
    }
  });
  it("preserves upstream status and rejects invalid responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({}, 429)));
    await expect(createBackendChallenge("a@b.com", "123456", id)).rejects.toMatchObject({ status: 429 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({}, 502)));
    await expect(createBackendChallenge("a@b.com", "123456", id)).rejects.toMatchObject({ status: 502, code: "BACKEND_HTTP_5XX" });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ token: "" })));
    await expect(issueBackendToken("a@b.com", id, "123456", id)).rejects.toBeInstanceOf(BackendAuthError);
  });

  it.each([
    ["ECONNREFUSED", "BACKEND_CONNECTION_REFUSED"],
    ["UND_ERR_CONNECT_TIMEOUT", "BACKEND_TIMEOUT"],
    ["ENOTFOUND", "BACKEND_DNS_FAILURE"],
  ])("classifies a nested %s without logging the original error text", async (networkCode, code) => {
    const socketError = Object.assign(new Error("private error context"), { code: networkCode });
    const cause = new AggregateError([socketError]);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed", { cause })));
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await expect(createBackendChallenge("a@b.com", "123456", id)).rejects.toMatchObject({ code });
      expect(JSON.parse(log.mock.calls.at(-1)?.[0])).toMatchObject({
        requestId: id, backendOrigin: "https://backend.example", path: "/auth/challenge", networkCode, code,
      });
      expect(log.mock.calls.flat().join("\n")).not.toContain("private error context");
    } finally {
      log.mockRestore();
    }
  });
});

describe("backend URL configuration", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("defaults to the IPv4 NestJS listener only in development", async () => {
    const { getBackendConfig } = await vi.importActual<typeof import("./config")>("./config");
    vi.stubEnv("BACKEND_URL", undefined);
    vi.stubEnv("AUTH_ISSUER_SECRET", "test-secret");
    vi.stubEnv("NODE_ENV", "development");
    expect(getBackendConfig().backendUrl).toBe("http://127.0.0.1:5000");
    vi.stubEnv("NODE_ENV", "production");
    expect(getBackendConfig).toThrow(expect.objectContaining({ code: "BACKEND_URL_MISSING" }));
  });

  it("uses the explicit server URL and rejects invalid URLs in development", async () => {
    const { getBackendConfig } = await vi.importActual<typeof import("./config")>("./config");
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AUTH_ISSUER_SECRET", "test-secret");
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://127.0.0.1:8080");
    vi.stubEnv("BACKEND_URL", "https://backend.example/api/");
    expect(getBackendConfig().backendUrl).toBe("https://backend.example/api");
    vi.stubEnv("BACKEND_URL", "https://user:password@backend.example");
    expect(getBackendConfig).toThrow(expect.objectContaining({ code: "BACKEND_URL_INVALID" }));
  });
});
