import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("./config", () => ({ getBackendConfig: () => ({ backendUrl: "https://backend.example", authIssuerSecret: "secret" }) }));
import { BackendAuthError, cancelBackendChallenge, createBackendChallenge, issueBackendToken } from "./backend";
const id = "123e4567-e89b-42d3-a456-426614174000";
const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
describe("backend auth contract", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("registers a leading-zero OTP and forwards the issuer secret", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply({ challengeId: id })); vi.stubGlobal("fetch", fetchMock);
    await expect(createBackendChallenge("admin@example.com", "000123")).resolves.toBe(id);
    expect(fetchMock).toHaveBeenCalledWith("https://backend.example/auth/challenge", expect.objectContaining({
      body: JSON.stringify({ email: "admin@example.com", otp: "000123" }),
      headers: expect.objectContaining({ "X-Auth-Issuer-Secret": "secret" }),
    }));
  });
  it("passes challenge ID on resend and login", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply({ challengeId: id })).mockResolvedValueOnce(reply({ token: "jwt" })); vi.stubGlobal("fetch", fetchMock);
    await createBackendChallenge("admin@example.com", "123456", id);
    await expect(issueBackendToken("admin@example.com", id, "123456")).resolves.toBe("jwt");
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ email: "admin@example.com", otp: "123456", challengeId: id }));
    expect(fetchMock.mock.calls[1][1].body).toBe(JSON.stringify({ email: "admin@example.com", challengeId: id, otp: "123456" }));
  });
  it("cancels a challenge", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply({ cancelled: true })); vi.stubGlobal("fetch", fetchMock);
    await cancelBackendChallenge(id);
    expect(fetchMock.mock.calls[0][1].body).toBe(JSON.stringify({ challengeId: id }));
  });
  it("preserves upstream status and rejects invalid responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({}, 429)));
    await expect(createBackendChallenge("a@b.com", "123456")).rejects.toMatchObject({ status: 429 });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ token: "" })));
    await expect(issueBackendToken("a@b.com", id, "123456")).rejects.toBeInstanceOf(BackendAuthError);
  });
});
