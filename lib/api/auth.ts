import { apiRequest } from "./client";

export type Admin = {
  _id?: string;
  email: string;
  isVerified?: boolean;
};

type SendOtpResponse = {
  message: string;
  challengeId: string;
};

type LoginResponse = {
  token: string;
  admin: Admin;
};

export function sendOtp(email: string, challengeId?: string) {
  return apiRequest<SendOtpResponse>("/api/auth/send-otp", {
    method: "POST",
    body: { email, challengeId },
    base: "same-origin",
  });
}

export function login(email: string, challengeId: string, otp: string) {
  return apiRequest<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: { email, challengeId, otp },
    base: "same-origin",
  });
}

export function getCurrentAdmin(token: string, signal?: AbortSignal) {
  return apiRequest<Admin>("/auth/me", { token, signal });
}
