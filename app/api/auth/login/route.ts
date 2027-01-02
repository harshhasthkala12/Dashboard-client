import { issueBackendToken, publicAuthError } from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { startAuthRequest } from "../../../../lib/server/auth/log";
import { isUuid, normalizeEmail, normalizeOtp } from "../../../../lib/server/auth/validation";

export async function POST(request: Request) {
  const trace = startAuthRequest("login");
  let body: { email?: unknown; challengeId?: unknown; otp?: unknown };
  try { body = await request.json(); }
  catch (error) { return trace.fail(400, "AUTH_INVALID_REQUEST", error); }

  const email = normalizeEmail(body?.email);
  const challengeId = body?.challengeId;
  const otp = normalizeOtp(body?.otp);
  if (!email || !isUuid(challengeId) || !otp) return trace.fail(400, "AUTH_INVALID_REQUEST");
  trace.identify(email);
  trace.log("auth.otp.verify.started");
  try {
    if (!getAdminEmails().has(email)) return trace.fail(401, "AUTH_UNAUTHORIZED");
    const token = await issueBackendToken(email, challengeId, otp, trace.requestId);
    trace.log("auth.otp.verify.success");
    return trace.success({ token, admin: { email } });
  } catch (error) {
    trace.log("auth.otp.verify.failed", { stage: "verify" });
    return trace.fail(...publicAuthError(error));
  }
}
