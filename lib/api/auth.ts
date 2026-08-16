import { apiRequest } from "./client";

export type Admin = {
  _id: string;
  email: string;
  isVerified: boolean;
};

type SendOtpResponse = {
  message: string;
};

type VerifyOtpResponse = {
  token: string;
  admin: Admin;
};

export function sendOtp(email: string) {
  return apiRequest<SendOtpResponse>("/auth/send-otp", {
    method: "POST",
    body: { email },
  });
}

export function verifyOtp(email: string, otp: string) {
  return apiRequest<VerifyOtpResponse>("/auth/verify-otp", {
    method: "POST",
    body: { email, otp },
  });
}

export function getCurrentAdmin(token: string, signal?: AbortSignal) {
  return apiRequest<Admin>("/auth/me", { token, signal });
}
