import { NextResponse } from "next/server";
import { randomInt, randomUUID } from "node:crypto";
import { BackendAuthError, cancelBackendChallenge, createBackendChallenge } from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { sendOtpEmail } from "../../../../lib/server/auth/mailer";
import { normalizeEmail } from "../../../../lib/server/auth/validation";

const GENERIC_MESSAGE = "If this email is authorized, an OTP has been sent.";

export async function POST(request: Request) {
  let body: { email?: unknown; challengeId?: unknown };
  try { body = (await request.json()) as typeof body; }
  catch { return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 }); }

  const email = normalizeEmail(body?.email);
  if (!email) return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 });
  const previousChallengeId = typeof body?.challengeId === "string" && /^[0-9a-f-]{36}$/i.test(body.challengeId) ? body.challengeId : undefined;

  try {
    if (!getAdminEmails().has(email)) {
      return NextResponse.json({ message: GENERIC_MESSAGE, challengeId: randomUUID() });
    }

    const otp = String(randomInt(100000, 1000000));
    const challengeId = await createBackendChallenge(email, otp, previousChallengeId);
    try {
      await sendOtpEmail(email, otp);
    } catch {
      try { await cancelBackendChallenge(challengeId); } catch { /* TTL will remove an unreachable challenge. */ }
      return NextResponse.json({ message: "Unable to send OTP. Please try again." }, { status: 503 });
    }
    return NextResponse.json({ message: GENERIC_MESSAGE, challengeId });
  } catch (error) {
    console.error("Unable to process OTP request", error instanceof BackendAuthError ? `backend status ${error.status}` : "backend unavailable");
    if (error instanceof BackendAuthError && error.status === 429) {
      return NextResponse.json({ message: "Please wait before requesting another OTP." }, { status: 429 });
    }
    if (error instanceof BackendAuthError && error.status === 401) {
      return NextResponse.json({ message: "OTP expired. Request a new OTP." }, { status: 401 });
    }
    return NextResponse.json({ message: "Unable to send OTP. Please try again." }, { status: 503 });
  }
}
