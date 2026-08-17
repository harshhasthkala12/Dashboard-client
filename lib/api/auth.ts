import { apiRequest } from "./client";

export type Admin = {
  _id?: string;
  email: string;
  isVerified?: boolean;
};

type SendOtpResponse = {
  message: string;
};

type LoginResponse = {
  token: string;
  admin: Admin;
};

export function sendOtp(email: string, otp: string) {
  return apiRequest<SendOtpResponse>("/api/auth/send-otp", {
    method: "POST",
    body: { email, otp },
    base: "same-origin",
  });
}

export function login(email: string) {
  return apiRequest<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: { email },
    base: "same-origin",
  });
}

export function getCurrentAdmin(token: string, signal?: AbortSignal) {
  return apiRequest<Admin>("/auth/me", { token, signal });
}
