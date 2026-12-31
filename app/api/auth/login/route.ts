import { NextResponse } from "next/server";
import { BackendAuthError, issueBackendToken } from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { isUuid, normalizeEmail, normalizeOtp } from "../../../../lib/server/auth/validation";

export async function POST(request: Request) {
  let body: { email?: unknown; challengeId?: unknown; otp?: unknown };
  try { body = await request.json() as typeof body; }
  catch { return NextResponse.json({ message: "Invalid sign-in request." }, { status: 400 }); }
  const email = normalizeEmail(body?.email);
  const challengeId = body?.challengeId;
  const otp = normalizeOtp(body?.otp);
  if (!email || !isUuid(challengeId) || !otp) return NextResponse.json({ message: "Please provide a valid email, challenge ID and six-digit OTP." }, { status: 400 });
  try {
    if (!getAdminEmails().has(email)) return NextResponse.json({ message: "Unable to sign in." }, { status: 401 });
    const token = await issueBackendToken(email, challengeId, otp);
    return NextResponse.json({ token, admin: { email } });
  } catch (error) {
    if (error instanceof BackendAuthError) {
      if (error.status === 400) return NextResponse.json({ message: "Invalid sign-in request." }, { status: 400 });
      if (error.status === 401) return NextResponse.json({ message: "Invalid or expired OTP. Request a new OTP." }, { status: 401 });
      if (error.status === 429) return NextResponse.json({ message: "Too many attempts. Please wait before trying again." }, { status: 429 });
    }
    return NextResponse.json({ message: "Sign-in is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
