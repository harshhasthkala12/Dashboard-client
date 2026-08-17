export const OTP_VALIDITY_MS = 5 * 60 * 1000;

export function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function verifyOtp(
  enteredOtp: string,
  generatedOtp: string,
  createdAt: number,
  now = Date.now(),
): "valid" | "invalid" | "expired" {
  if (now - createdAt > OTP_VALIDITY_MS) return "expired";
  return enteredOtp === generatedOtp ? "valid" : "invalid";
}
