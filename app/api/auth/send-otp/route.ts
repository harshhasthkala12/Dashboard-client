import { randomInt, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { BackendAuthError, cancelBackendChallenge, createBackendChallenge } from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { sendOtpEmail } from "../../../../lib/server/auth/mailer";
import { isUuid, normalizeEmail } from "../../../../lib/server/auth/validation";

const MESSAGE = "If this email is authorized, an OTP has been sent.";

export async function POST(request: Request) {
  let body: { email?: unknown; challengeId?: unknown };
  try { body = await request.json() as typeof body; }
  catch { return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 }); }
  const email = normalizeEmail(body?.email);
  if (!email || (body.challengeId !== undefined && !isUuid(body.challengeId))) {
    return NextResponse.json({ message: "Please provide a valid email and challenge ID." }, { status: 400 });
  }
  try {
    if (!getAdminEmails().has(email)) return NextResponse.json({ message: MESSAGE, challengeId: randomUUID() });
    const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const challengeId = await createBackendChallenge(email, otp, body.challengeId as string | undefined);
    try { await sendOtpEmail(email, otp); }
    catch {
      try { await cancelBackendChallenge(challengeId); } catch { /* Best effort cleanup. */ }
      return NextResponse.json({ message: "Unable to send OTP. Please try again." }, { status: 503 });
    }
    return NextResponse.json({ message: MESSAGE, challengeId });
  } catch (error) {
    if (error instanceof BackendAuthError) {
      if (error.status === 429) return NextResponse.json({ message: "Please wait before requesting another OTP." }, { status: 429 });
      if (error.status === 401) return NextResponse.json({ message: "OTP expired. Please request a new OTP." }, { status: 401 });
      if (error.status === 400) return NextResponse.json({ message: "Invalid OTP request." }, { status: 400 });
    }
    return NextResponse.json({ message: "Unable to send OTP. Please try again." }, { status: 503 });
  }
}
