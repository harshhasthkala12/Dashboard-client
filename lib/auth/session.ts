import { store } from "@/store";
import { clearCredentials } from "@/store/slices/authSlice";
import { clearStoredAuth, getStoredToken } from "./storage";

export function clearSessionForToken(token: string): boolean {
  const activeToken = store.getState().auth.accessToken;
  if (getStoredToken() !== token || (activeToken !== null && activeToken !== token)) {
    return false;
  }

  clearStoredAuth();
  store.dispatch(clearCredentials());
  return true;
}
