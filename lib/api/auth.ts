import { authFailure } from "../auth/failure";
import { logAuth, newAuthAction, type AuthAction } from "../auth/trace";
import { ApiError, apiRequest, type ApiRequestOptions } from "./client";

export type Admin = {
  _id?: string;
  email: string;
  isVerified?: boolean;
};

export type SendOtpResponse = {
  message: string;
  challengeId: string;
};

type LoginResponse = {
  token: string;
  admin: Admin;
};

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authRequest<T>(
  action: AuthAction, path: string, options: ApiRequestOptions, valid: (value: T) => boolean,
): Promise<T> {
  const started = Date.now();
  let status: number | undefined;
  logAuth("auth.client.request.started", action, { stage: path });
  try {
    const data = await apiRequest<T>(path, {
      ...options,
      requestId: path === "/auth/me" ? action.requestId : undefined,
      onResponse(response) {
        status = response.status;
        const id = response.headers.get("X-Request-ID");
        if (id && uuid.test(id)) action.requestId = id;
      },
    });
    if (!valid(data)) throw new ApiError(502, null);
    logAuth("auth.client.request.completed", action, { stage: path, status, durationMs: Date.now() - started });
    return data;
  } catch (error) {
    const aborted = options.signal?.aborted;
    logAuth(aborted ? "auth.client.request.aborted" : "auth.client.request.failed", action, {
      stage: path, durationMs: Date.now() - started, ...(aborted ? {} : authFailure(error)),
    });
    throw error;
  }
}

export function sendOtp(email: string, challengeId?: string, action = newAuthAction()) {
  return authRequest<SendOtpResponse>(action, "/api/auth/send-otp", {
    method: "POST",
    body: { email, ...(challengeId ? { challengeId } : {}) },
    base: "same-origin",
  }, data => typeof data?.challengeId === "string" && uuid.test(data.challengeId));
}

export function login(email: string, challengeId: string, otp: string, action = newAuthAction()) {
  return authRequest<LoginResponse>(action, "/api/auth/login", {
    method: "POST",
    body: { email, challengeId, otp },
    base: "same-origin",
  }, data => typeof data?.token === "string" && !!data.token && data?.admin?.email === email.trim().toLowerCase());
}

export function getCurrentAdmin(token: string, signal?: AbortSignal, action = newAuthAction(true)) {
  return authRequest<Admin>(action, "/auth/me", { token, signal },
    data => typeof data?.email === "string" && !!data.email);
}
