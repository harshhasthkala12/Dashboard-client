import nodemailer from "nodemailer";
import { getEmailConfig } from "./config";

export async function sendOtpEmail(email: string, otp: string) {
  const { emailUser, emailAppPassword } = getEmailConfig();
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com", port: 465, secure: true,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
    auth: { user: emailUser, pass: emailAppPassword },
  });
  await transporter.sendMail({
    from: `Harsh Hasthkala Admin <${emailUser}>`, to: email,
    subject: "Your admin dashboard OTP",
    text: `Your Harsh Hasthkala Admin Dashboard OTP is:\n\n${otp}\n\nThis OTP was requested for admin login.\n\nIf you did not request this OTP, ignore this email.`,
  });
}
