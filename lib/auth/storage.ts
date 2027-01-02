import { logAuth, newAuthAction } from "./trace";

const TOKEN_KEY = "admin_access_token";
const EMAIL_KEY = "admin_email";

function getStorage() {
  return typeof window === "undefined" ? null : window.localStorage;
}

export const getStoredToken = () => getStorage()?.getItem(TOKEN_KEY) ?? null;
export const setStoredToken = (token: string) =>
  getStorage()?.setItem(TOKEN_KEY, token);
export const removeStoredToken = () => getStorage()?.removeItem(TOKEN_KEY);
export const getStoredEmail = () => getStorage()?.getItem(EMAIL_KEY) ?? null;
export const setStoredEmail = (email: string) =>
  getStorage()?.setItem(EMAIL_KEY, email);
export const removeStoredEmail = () => getStorage()?.removeItem(EMAIL_KEY);

export function clearStoredAuth(
  source: "dashboard" | "session_provider" | "expired_session" | "api" = "api",
  action = newAuthAction(),
) {
  removeStoredToken();
  removeStoredEmail();
  logAuth("auth.logout", action, { source });
}
