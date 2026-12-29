import { NextResponse } from "next/server";
import { BackendAuthError, issueBackendToken } from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { normalizeEmail, normalizeOtp } from "../../../../lib/server/auth/validation";

export async function POST(request: Request) {
  let body: { email?: unknown; challengeId?: unknown; otp?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 });
  }

  const email = normalizeEmail(body?.email);
  if (!email) return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 });
  const challengeId = typeof body?.challengeId === "string" && /^[0-9a-f-]{36}$/i.test(body.challengeId) ? body.challengeId : null;
  const otp = normalizeOtp(body?.otp);
  if (!challengeId || !otp) return NextResponse.json({ message: "Invalid or expired OTP. Request a new OTP." }, { status: 401 });

  try {
    if (!getAdminEmails().has(email)) {
      return NextResponse.json({ message: "Unable to sign in." }, { status: 401 });
    }
    const token = await issueBackendToken(email, challengeId, otp);
    return NextResponse.json({ token, admin: { email } });
  } catch (error) {
    console.error("Unable to complete admin login", error instanceof BackendAuthError ? `backend status ${error.status}` : "backend unavailable");
    if (error instanceof BackendAuthError && error.status === 401) {
      return NextResponse.json({ message: "Invalid or expired OTP. Request a new OTP." }, { status: 401 });
    }
    if (error instanceof BackendAuthError && error.status === 429) {
      return NextResponse.json({ message: "Sign-in is temporarily rate limited. Please wait and try again." }, { status: 429 });
    }
    return NextResponse.json({ message: "Unable to finish sign-in. Request a new OTP if this persists." }, { status: 502 });
  }
}
