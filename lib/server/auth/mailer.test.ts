import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ sendMail: vi.fn(), createTransport: vi.fn() }));
vi.mock("nodemailer", () => ({ default: { createTransport: mocks.createTransport } }));
vi.mock("./config", () => ({ getEmailConfig: () => ({
  emailUser: "mailer@example.com", emailAppPassword: "gmail-app-password",
}) }));
import { sendOtpEmail } from "./mailer";

describe("sendOtpEmail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createTransport.mockReturnValue({ sendMail: mocks.sendMail });
    mocks.sendMail.mockResolvedValue(undefined);
  });

  it("uses Gmail SMTP server-side and sends the supplied OTP", async () => {
    await sendOtpEmail("admin@example.com", "483921");
    expect(mocks.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: "smtp.gmail.com", port: 465, secure: true,
      auth: { user: "mailer@example.com", pass: "gmail-app-password" },
    }));
    expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: "admin@example.com", text: expect.stringContaining("483921"),
    }));
    expect(mocks.sendMail.mock.calls[0][0].text).toContain("requested for admin login");
  });
});
