import { beforeEach, describe, expect, it, vi } from "vitest";
const { createBackendChallenge, cancelBackendChallenge, completeBackendChallenge, sendOtpEmail, randomInt } = vi.hoisted(() => ({ createBackendChallenge: vi.fn(), cancelBackendChallenge: vi.fn(), completeBackendChallenge: vi.fn(), sendOtpEmail: vi.fn(), randomInt: vi.fn() }));
vi.mock("node:crypto", async (importOriginal) => ({ ...await importOriginal<typeof import("node:crypto")>(), randomInt }));
vi.mock("../../../../lib/server/auth/backend", async (original) => ({
  ...await original<typeof import("../../../../lib/server/auth/backend")>(),
  createBackendChallenge, cancelBackendChallenge, completeBackendChallenge,
}));
vi.mock("../../../../lib/server/auth/config", () => ({ getAdminEmails: () => new Set(["admin@example.com"]) }));
vi.mock("../../../../lib/server/auth/mailer", () => ({ sendOtpEmail }));
import { POST } from "./route";
import { BackendAuthError } from "../../../../lib/server/auth/backend";
const id = "123e4567-e89b-42d3-a456-426614174000";
const request = (body: object) => new Request("http://localhost/api/auth/send-otp", { method: "POST", body: JSON.stringify(body) });
describe("send OTP", () => {
  beforeEach(() => { vi.clearAllMocks(); randomInt.mockReturnValue(123); createBackendChallenge.mockResolvedValue({ challengeId: id, reservationId: id, window: "123" }); sendOtpEmail.mockResolvedValue(undefined); cancelBackendChallenge.mockResolvedValue(undefined); completeBackendChallenge.mockResolvedValue(undefined); });
  it("generates on server and never returns the OTP", async () => {
    const response = await POST(request({ email: " ADMIN@example.com ", otp: "999999" }));
    expect(createBackendChallenge).toHaveBeenCalledWith("admin@example.com", "000123", expect.any(String), undefined);
    expect(sendOtpEmail).toHaveBeenCalledWith("admin@example.com", "000123");
    expect(completeBackendChallenge).toHaveBeenCalledWith("admin@example.com", { challengeId: id, reservationId: id, window: "123" }, expect.any(String));
    expect(await response.json()).toEqual({ message: "If this email is authorized, an OTP has been sent.", challengeId: id });
  });
  it("returns an unusable challenge for unauthorized email", async () => {
    const response = await POST(request({ email: "other@example.com" }));
    expect((await response.json()).challengeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(createBackendChallenge).not.toHaveBeenCalled(); expect(sendOtpEmail).not.toHaveBeenCalled();
  });
  it("passes resend ID and preserves cooldown", async () => {
    await POST(request({ email: "admin@example.com", challengeId: id }));
    expect(createBackendChallenge).toHaveBeenCalledWith("admin@example.com", "000123", expect.any(String), id);
    createBackendChallenge.mockRejectedValue(new BackendAuthError(429, "OTP_RESEND_COOLDOWN", 31));
    const response = await POST(request({ email: "admin@example.com", challengeId: id }));
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("31");
    expect(await response.json()).toMatchObject({ code: "OTP_RESEND_COOLDOWN", retryAfterSeconds: 31 });
  });
  it("keeps distinct backend 429 codes and a request ID", async () => {
    createBackendChallenge.mockRejectedValue(new BackendAuthError(429, "OTP_SEND_LIMIT_EXCEEDED"));
    const response = await POST(request({ email: "admin@example.com" }));
    expect(response.status).toBe(429);
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(await response.json()).toEqual({ statusCode: 429, code: "OTP_SEND_LIMIT_EXCEEDED", message: "Too many OTP requests. Please try again later." });
  });
  it("cancels a challenge when SMTP fails", async () => {
    sendOtpEmail.mockRejectedValue(new Error("smtp"));
    expect((await POST(request({ email: "admin@example.com" }))).status).toBe(503);
    expect(cancelBackendChallenge).toHaveBeenCalledWith("admin@example.com", { challengeId: id, reservationId: id, window: "123" }, expect.any(String));
    expect(completeBackendChallenge).not.toHaveBeenCalled();
  });
  it("keeps a delivered reservation when confirmation fails", async () => {
    completeBackendChallenge.mockRejectedValueOnce(new BackendAuthError(503));
    const result = await POST(request({ email: "admin@example.com" }));
    expect(result.status).toBe(503);
    expect(cancelBackendChallenge).not.toHaveBeenCalled();
    expect(sendOtpEmail).toHaveBeenCalledTimes(1);
    expect(await result.json()).not.toHaveProperty("challengeId");
  });
  it("links a failure and cancellation without exposing receipt, SMTP text or secrets", async () => {
    const logger = vi.spyOn(console, "log").mockImplementation(() => {});
    sendOtpEmail.mockRejectedValue(new Error("admin@example.com 000123 test-password Bearer token-value"));
    try {
      const result = await POST(request({ email: "admin@example.com" }));
      const requestId = result.headers.get("x-request-id");
      expect(createBackendChallenge.mock.calls[0][2]).toBe(requestId);
      expect(cancelBackendChallenge.mock.calls[0][2]).toBe(requestId);
      const lines = logger.mock.calls.map(args => String(args[0]));
      for (const line of lines) expect(JSON.parse(line)).toMatchObject({ requestId });
      expect(lines.join("") + await result.text()).not.toMatch(/admin@example|000123|test-password|token-value|reservationId/);
    } finally { logger.mockRestore(); }
  });
});
