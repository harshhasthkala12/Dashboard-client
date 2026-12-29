// @vitest-environment jsdom

import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { store } from "@/store";
import { clearCredentials, setCredentials } from "@/store/slices/authSlice";
import { getStoredEmail, getStoredToken, setStoredEmail, setStoredToken } from "@/lib/auth/storage";

vi.mock("./config", () => ({ API_BASE_URL: "http://localhost:5000" }));
import { ApiError, apiRequest } from "./client";

describe("bearer request session cleanup", () => {
  beforeEach(() => {
    window.localStorage.clear();
    store.dispatch(clearCredentials());
    setStoredToken("device-a-token");
    setStoredEmail("admin@example.com");
    store.dispatch(setCredentials({ accessToken: "device-a-token", email: "admin@example.com" }));
  });

  afterEach(() => vi.unstubAllGlobals());

  it("clears only the active browser session after a backend 401", async () => {
    window.localStorage.setItem("dashboard-preference", "keep-me");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(apiRequest("/auth/me", { token: "device-a-token" })).rejects.toBeInstanceOf(ApiError);

    expect(getStoredToken()).toBeNull();
    expect(getStoredEmail()).toBeNull();
    expect(store.getState().auth.accessToken).toBeNull();
    expect(window.localStorage.getItem("dashboard-preference")).toBe("keep-me");
  });

  it("does not clear a newer login when an old request returns 401", async () => {
    let finishRequest!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn().mockReturnValue(new Promise<Response>((resolve) => { finishRequest = resolve; })));
    const oldRequest = apiRequest("/auth/me", { token: "device-a-token" });

    setStoredToken("device-a-new-token");
    setStoredEmail("admin@example.com");
    store.dispatch(setCredentials({ accessToken: "device-a-new-token", email: "admin@example.com" }));
    finishRequest(new Response(null, { status: 401 }));

    await expect(oldRequest).rejects.toBeInstanceOf(ApiError);
    expect(getStoredToken()).toBe("device-a-new-token");
    expect(store.getState().auth.accessToken).toBe("device-a-new-token");
  });

  it.each([500, 503])("keeps the session after backend %i", async (status) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));
    await expect(apiRequest("/auth/me", { token: "device-a-token" })).rejects.toBeInstanceOf(ApiError);
    expect(getStoredToken()).toBe("device-a-token");
    expect(store.getState().auth.accessToken).toBe("device-a-token");
  });

  it("keeps the session after a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Network unavailable")));
    await expect(apiRequest("/auth/me", { token: "device-a-token" })).rejects.toBeInstanceOf(TypeError);
    expect(getStoredToken()).toBe("device-a-token");
    expect(store.getState().auth.accessToken).toBe("device-a-token");
  });

  it("does not clear the active session for a 401 from an unauthenticated login route", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));
    await expect(apiRequest("/api/auth/login", { base: "same-origin", method: "POST" })).rejects.toBeInstanceOf(ApiError);
    expect(getStoredToken()).toBe("device-a-token");
    expect(store.getState().auth.accessToken).toBe("device-a-token");
  });
});
