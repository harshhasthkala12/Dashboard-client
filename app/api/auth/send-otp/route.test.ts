import { beforeEach, describe, expect, it, vi } from "vitest";

const sendOtpEmail = vi.hoisted(() => vi.fn());
const createBackendChallenge = vi.hoisted(() => vi.fn());
const cancelBackendChallenge = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/server/auth/backend", () => ({
  createBackendChallenge, cancelBackendChallenge,
  BackendAuthError: class BackendAuthError extends Error {
    constructor(public readonly status: number) { super(`Backend failed with status ${status}`); }
  },
}));
vi.mock("../../../../lib/server/auth/config", () => ({
  getAdminEmails: () => new Set(["admin@example.com"]),
}));
vi.mock("../../../../lib/server/auth/mailer", () => ({ sendOtpEmail }));

import { POST } from "./route";

const request = (email: unknown, challengeId?: string) => new Request("http://localhost/api/auth/send-otp", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, challengeId }),
});

describe("POST /api/auth/send-otp", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendOtpEmail.mockResolvedValue(undefined);
    createBackendChallenge.mockResolvedValue("123e4567-e89b-42d3-a456-426614174000");
    cancelBackendChallenge.mockResolvedValue(undefined);
  });

  it("creates a server-side OTP and returns only its opaque challenge ID", async () => {
    const response = await POST(request(" ADMIN@example.com "));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({ message: "If this email is authorized, an OTP has been sent.", challengeId: "123e4567-e89b-42d3-a456-426614174000" });
    expect(createBackendChallenge).toHaveBeenCalledWith("admin@example.com", expect.stringMatching(/^\d{6}$/), undefined);
    expect(sendOtpEmail).toHaveBeenCalledWith("admin@example.com", expect.stringMatching(/^\d{6}$/));
    const emailedOtp = sendOtpEmail.mock.calls[0][1] as string;
    expect(JSON.stringify(body)).not.toContain(emailedOtp);
  });

  it("uses a generic response and sends no mail for an unauthorized email", async () => {
    const response = await POST(request("other@example.com"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "If this email is authorized, an OTP has been sent.", challengeId: expect.any(String) });
    expect(sendOtpEmail).not.toHaveBeenCalled();
    expect(createBackendChallenge).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", async () => {
    expect((await POST(request("bad-email"))).status).toBe(400);
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });

  it("cancels a challenge when email delivery fails", async () => {
    sendOtpEmail.mockRejectedValue(new Error("SMTP down"));
    const response = await POST(request("admin@example.com"));
    expect(response.status).toBe(503);
    expect(cancelBackendChallenge).toHaveBeenCalledWith("123e4567-e89b-42d3-a456-426614174000");
  });

  it("returns a recoverable error without sending email when NestJS is unavailable", async () => {
    createBackendChallenge.mockRejectedValue(new Error("backend unavailable"));
    const response = await POST(request("admin@example.com"));
    expect(response.status).toBe(503);
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });
});
