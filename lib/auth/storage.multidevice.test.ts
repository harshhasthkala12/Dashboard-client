import { afterEach, describe, expect, it, vi } from "vitest";
import { configureStore } from "@reduxjs/toolkit";
import authReducer, { clearCredentials, setCredentials } from "@/store/slices/authSlice";
import { clearStoredAuth, getStoredToken, setStoredEmail, setStoredToken } from "./storage";

afterEach(() => vi.unstubAllGlobals());

function browserStorage(): Storage {
  const entries = new Map<string, string>();
  return {
    get length() { return entries.size; },
    key(index) { return [...entries.keys()][index] ?? null; },
    getItem(key) { return entries.get(key) ?? null; },
    setItem(key, value) { entries.set(key, value); },
    removeItem(key) { entries.delete(key); },
    clear() { entries.clear(); },
  };
}

describe("independent browser sessions", () => {
  it("logging out in one browser leaves another browser authenticated", () => {
    const browserA = { localStorage: browserStorage() };
    const browserB = { localStorage: browserStorage() };
    const storeA = configureStore({ reducer: { auth: authReducer } });
    const storeB = configureStore({ reducer: { auth: authReducer } });

    vi.stubGlobal("window", browserA);
    setStoredToken("device-a-token");
    setStoredEmail("admin@example.com");
    storeA.dispatch(setCredentials({ accessToken: "device-a-token", email: "admin@example.com" }));

    vi.stubGlobal("window", browserB);
    setStoredToken("device-b-token");
    setStoredEmail("admin@example.com");
    storeB.dispatch(setCredentials({ accessToken: "device-b-token", email: "admin@example.com" }));

    vi.stubGlobal("window", browserA);
    clearStoredAuth();
    storeA.dispatch(clearCredentials());
    expect(getStoredToken()).toBeNull();
    expect(storeA.getState().auth.isAuthenticated).toBe(false);

    vi.stubGlobal("window", browserB);
    expect(getStoredToken()).toBe("device-b-token");
    expect(storeB.getState().auth.accessToken).toBe("device-b-token");
    expect(storeB.getState().auth.isAuthenticated).toBe(true);
  });
});
