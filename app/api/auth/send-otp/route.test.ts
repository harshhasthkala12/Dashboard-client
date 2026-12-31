import { beforeEach, describe, expect, it, vi } from "vitest";
const { createBackendChallenge, cancelBackendChallenge, sendOtpEmail, randomInt } = vi.hoisted(() => ({ createBackendChallenge: vi.fn(), cancelBackendChallenge: vi.fn(), sendOtpEmail: vi.fn(), randomInt: vi.fn() }));
vi.mock("node:crypto", async (importOriginal) => ({ ...await importOriginal<typeof import("node:crypto")>(), randomInt }));
vi.mock("../../../../lib/server/auth/backend", () => ({ createBackendChallenge, cancelBackendChallenge, BackendAuthError: class BackendAuthError extends Error { constructor(public status: number) { super(); } } }));
vi.mock("../../../../lib/server/auth/config", () => ({ getAdminEmails: () => new Set(["admin@example.com"]) }));
vi.mock("../../../../lib/server/auth/mailer", () => ({ sendOtpEmail }));
import { POST } from "./route";
import { BackendAuthError } from "../../../../lib/server/auth/backend";
const id = "123e4567-e89b-42d3-a456-426614174000";
const request = (body: object) => new Request("http://localhost/api/auth/send-otp", { method: "POST", body: JSON.stringify(body) });
describe("send OTP", () => {
  beforeEach(() => { vi.clearAllMocks(); randomInt.mockReturnValue(123); createBackendChallenge.mockResolvedValue(id); sendOtpEmail.mockResolvedValue(undefined); cancelBackendChallenge.mockResolvedValue(undefined); });
  it("generates on server and never returns the OTP", async () => {
    const response = await POST(request({ email: " ADMIN@example.com ", otp: "999999" }));
    expect(createBackendChallenge).toHaveBeenCalledWith("admin@example.com", "000123", undefined);
    expect(sendOtpEmail).toHaveBeenCalledWith("admin@example.com", "000123");
    expect(await response.json()).toEqual({ message: "If this email is authorized, an OTP has been sent.", challengeId: id });
  });
  it("returns an unusable challenge for unauthorized email", async () => {
    const response = await POST(request({ email: "other@example.com" }));
    expect((await response.json()).challengeId).toMatch(/^[0-9a-f-]{36}$/);
    expect(createBackendChallenge).not.toHaveBeenCalled(); expect(sendOtpEmail).not.toHaveBeenCalled();
  });
  it("passes resend ID and preserves cooldown", async () => {
    await POST(request({ email: "admin@example.com", challengeId: id }));
    expect(createBackendChallenge).toHaveBeenCalledWith("admin@example.com", "000123", id);
    createBackendChallenge.mockRejectedValue(new BackendAuthError(429));
    expect((await POST(request({ email: "admin@example.com", challengeId: id }))).status).toBe(429);
  });
  it("cancels a challenge when SMTP fails", async () => {
    sendOtpEmail.mockRejectedValue(new Error("smtp"));
    expect((await POST(request({ email: "admin@example.com" }))).status).toBe(503);
    expect(cancelBackendChallenge).toHaveBeenCalledWith(id);
  });
});
