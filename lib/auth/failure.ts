import { ApiError } from "../api/client";
import { isAuthCode, type AuthCode } from "./messages";

export function authFailure(error: unknown) {
  const status = error instanceof ApiError ? error.status : undefined;
  const data = error instanceof ApiError ? error.data : null;
  const body = data && typeof data === "object" ? data as Record<string, unknown> : {};
  const retry = body.retryAfterSeconds;
  const retryAfterSeconds = typeof retry === "number" && Number.isInteger(retry) && retry > 0 && retry <= 600
    ? retry : undefined;
  let code: AuthCode;
  if (status && status >= 500 && body.code !== "OTP_EMAIL_DELIVERY_FAILED") code = "AUTH_SERVICE_UNAVAILABLE";
  else if (isAuthCode(body.code)) code = body.code;
  else if (status === 429) code = "AUTH_UPSTREAM_RATE_LIMITED";
  else if (status === 400) code = "AUTH_INVALID_REQUEST";
  else if (status === 401) code = "AUTH_UNAUTHORIZED";
  else code = "AUTH_SERVICE_UNAVAILABLE";
  return { status, code, retryAfterSeconds };
}
