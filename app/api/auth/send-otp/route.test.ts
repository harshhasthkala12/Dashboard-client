import { beforeEach, describe, expect, it, vi } from "vitest";

const sendOtpEmail = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/server/auth/config", () => ({
  getAdminEmails: () => new Set(["admin@example.com"]),
}));
vi.mock("../../../../lib/server/auth/mailer", () => ({ sendOtpEmail }));

import { POST } from "./route";

const request = (email: unknown, otp: unknown) => new Request("http://localhost/api/auth/send-otp", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, otp }),
});

describe("POST /api/auth/send-otp", () => {
  beforeEach(() => { vi.clearAllMocks(); sendOtpEmail.mockResolvedValue(undefined); });

  it("sends the frontend-generated OTP to an authorized email", async () => {
    const response = await POST(request(" ADMIN@example.com ", "483921"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "OTP sent" });
    expect(sendOtpEmail).toHaveBeenCalledWith("admin@example.com", "483921");
  });

  it("uses a generic response and sends no mail for an unauthorized email", async () => {
    const response = await POST(request("other@example.com", "483921"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "If this email is authorized, an OTP has been sent." });
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });

  it("rejects an invalid email or OTP", async () => {
    expect((await POST(request("bad-email", "483921"))).status).toBe(400);
    expect((await POST(request("admin@example.com", "123"))).status).toBe(400);
    expect(sendOtpEmail).not.toHaveBeenCalled();
  });
});
