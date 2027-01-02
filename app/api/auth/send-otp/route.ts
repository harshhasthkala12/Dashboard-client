import { randomInt, randomUUID } from "node:crypto";
import {
  cancelBackendChallenge, completeBackendChallenge, createBackendChallenge, publicAuthError,
} from "../../../../lib/server/auth/backend";
import { getAdminEmails } from "../../../../lib/server/auth/config";
import { errorFrames, startAuthRequest } from "../../../../lib/server/auth/log";
import { sendOtpEmail } from "../../../../lib/server/auth/mailer";
import { isUuid, normalizeEmail } from "../../../../lib/server/auth/validation";

const message = "If this email is authorized, an OTP has been sent.";

export async function POST(request: Request) {
  const trace = startAuthRequest("send_otp");
  let body: { email?: unknown; challengeId?: unknown };
  try { body = await request.json(); }
  catch (error) { return trace.fail(400, "AUTH_INVALID_REQUEST", error); }
  const email = normalizeEmail(body?.email);
  const previous = body?.challengeId;
  if (!email || (previous !== undefined && !isUuid(previous))) return trace.fail(400, "AUTH_INVALID_REQUEST");

  trace.identify(email);
  trace.log(previous ? "auth.otp.resend.started" : "auth.otp.send.started");
  try {
    if (!getAdminEmails().has(email)) {
      trace.log("auth.otp.send.skipped", { reason: "NOT_ALLOWLISTED" });
      return trace.success({ message, challengeId: randomUUID() });
    }
    const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
    trace.log("auth.otp.generated");
    const challenge = await createBackendChallenge(email, otp, trace.requestId, previous);
    trace.log("auth.otp.email.started");
    try {
      await sendOtpEmail(email, otp);
    } catch (error) {
      const smtpCode = error && typeof error === "object" && "responseCode" in error &&
        typeof error.responseCode === "number" && error.responseCode >= 400 && error.responseCode < 600
        ? error.responseCode : undefined;
      trace.log("auth.otp.email.failed", {
        stage: "smtp", status: 503, code: "OTP_EMAIL_DELIVERY_FAILED", smtpCode,
        message: "SMTP delivery failed.", stack: errorFrames(error),
      });
      try {
        await cancelBackendChallenge(email, challenge, trace.requestId);
        trace.log("auth.otp.challenge.cancelled");
      } catch (cleanupError) {
        trace.log("auth.otp.challenge.cancel_failed", {
          stage: "cancel", status: 503, code: "OTP_REFUND_UNCONFIRMED", message: "Delivery cancellation failed.",
          stack: errorFrames(cleanupError),
        });
      }
      return trace.fail(503, "OTP_EMAIL_DELIVERY_FAILED", error);
    }

    trace.log("auth.otp.email.success");
    // SMTP has already accepted the message. An ambiguous confirmation must never release quota.
    try {
      await completeBackendChallenge(email, challenge, trace.requestId);
    } catch (error) {
      trace.log("auth.otp.email.confirm_failed", {
        stage: "confirm", status: 503, code: "OTP_CONFIRM_FAILED",
        message: "Unable to confirm delivery.", stack: errorFrames(error),
      });
      return trace.fail(503, "AUTH_SERVICE_UNAVAILABLE", error);
    }
    return trace.success({ message, challengeId: challenge.challengeId });
  } catch (error) {
    trace.log("auth.otp.send.failed", { stage: "challenge" });
    return trace.fail(...publicAuthError(error));
  }
}
