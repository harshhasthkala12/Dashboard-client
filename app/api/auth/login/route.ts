import { NextResponse } from "next/server";
import { issueBackendToken } from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { normalizeEmail } from "../../../../lib/server/auth/validation";

export async function POST(request: Request) {
  let body: { email?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 });
  }

  const email = normalizeEmail(body?.email);
  if (!email) return NextResponse.json({ message: "Please enter a valid email address." }, { status: 400 });

  try {
    if (!getAdminEmails().has(email)) {
      return NextResponse.json({ message: "Unable to sign in." }, { status: 401 });
    }
    const token = await issueBackendToken(email);
    return NextResponse.json({ token, admin: { email } });
  } catch (error) {
    console.error("Unable to complete admin login", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ message: "Unable to sign in. Please try again." }, { status: 502 });
  }
}
