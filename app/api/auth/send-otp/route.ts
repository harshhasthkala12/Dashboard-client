import { NextResponse } from "next/server";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { sendOtpEmail } from "../../../../lib/server/auth/mailer";
import { normalizeEmail, normalizeOtp } from "../../../../lib/server/auth/validation";

const GENERIC_MESSAGE = "If this email is authorized, an OTP has been sent.";

export async function POST(request: Request) {
  let body: { email?: unknown; otp?: unknown };
  try { body = (await request.json()) as typeof body; }
  catch { return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 }); }

  const email = normalizeEmail(body?.email);
  const otp = normalizeOtp(body?.otp);
  if (!email || !otp) return NextResponse.json({ message: "Please provide a valid email and OTP." }, { status: 400 });

  try {
    if (!getAdminEmails().has(email)) {
      return NextResponse.json({ message: GENERIC_MESSAGE });
    }

    try {
      await sendOtpEmail(email, otp);
    } catch (error) {
      console.error("Unable to deliver admin OTP email", error instanceof Error ? error.message : "Unknown error");
      return NextResponse.json({ message: "Unable to send OTP. Please try again." }, { status: 503 });
    }
    return NextResponse.json({ message: "OTP sent" });
  } catch (error) {
    console.error("Unable to process OTP request", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ message: "Unable to send OTP. Please try again." }, { status: 500 });
  }
}
