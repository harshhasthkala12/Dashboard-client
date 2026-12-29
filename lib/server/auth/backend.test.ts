import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./config", () => ({ getBackendConfig: () => ({
  backendUrl: "https://backend.example", authIssuerSecret: "issuer-secret",
}) }));
import { BackendAuthError, issueBackendToken } from "./backend";

describe("issueBackendToken", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("calls NestJS server-to-server with the issuer header", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ token: "jwt" }), {
      status: 200, headers: { "Content-Type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(issueBackendToken("admin@example.com", "challenge", "483921")).resolves.toBe("jwt");
    expect(fetchMock).toHaveBeenCalledWith("https://backend.example/auth/login", expect.objectContaining({
      method: "POST",
      headers: expect.objectContaining({ "X-Auth-Issuer-Secret": "issuer-secret" }),
      body: JSON.stringify({ email: "admin@example.com", challengeId: "challenge", otp: "483921" }),
    }));
  });

  it("preserves a backend 429 for the login route", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 429 })));
    await expect(issueBackendToken("admin@example.com", "challenge", "483921")).rejects.toEqual(new BackendAuthError(429));
  });
});
