// Public wording shared by the Next.js routes and the browser. An upstream
// response (including a hosting provider's HTML or JSON) is never UI copy.
export const authMessages = {
  AUTH_INVALID_REQUEST: "Invalid request. Check your email and OTP.",
  AUTH_UNAUTHORIZED: "Unable to sign in.",
  AUTH_SERVICE_UNAVAILABLE: "Service temporarily unavailable. Please try again.",
  AUTH_UPSTREAM_RATE_LIMITED: "The sign-in service is limiting requests. Please try again later.",
  OTP_RESEND_COOLDOWN: "Please wait before resending the OTP.",
  OTP_SEND_LIMIT_EXCEEDED: "Too many OTP requests. Please try again later.",
  OTP_RESEND_CONFLICT: "Another request is already in progress. Please wait before resending.",
  OTP_EMAIL_DELIVERY_FAILED: "Unable to send OTP. Please try again.",
  OTP_INVALID_OR_EXPIRED: "Invalid or expired OTP. Request a new OTP.",
  OTP_CHALLENGE_EXPIRED: "OTP expired. Please request a new OTP.",
  OTP_ATTEMPTS_EXHAUSTED: "Too many incorrect attempts. Please request a new OTP.",
} as const;

export type AuthCode = keyof typeof authMessages;

export function isAuthCode(code: unknown): code is AuthCode {
  return typeof code === "string" && Object.hasOwn(authMessages, code);
}
