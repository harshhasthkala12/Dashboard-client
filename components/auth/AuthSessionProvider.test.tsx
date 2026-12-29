// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import type { ReactNode } from "react";
import { ApiError } from "@/lib/api/client";
import { AuthSessionProvider } from "./AuthSessionProvider";
import { GuestBoundary } from "./GuestBoundary";
import { setStoredToken } from "@/lib/auth/storage";
import authReducer from "@/store/slices/authSlice";
import { setCredentials } from "@/store/slices/authSlice";

const mocks = vi.hoisted(() => ({
  getCurrentAdmin: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@/lib/api/auth", () => ({ getCurrentAdmin: mocks.getCurrentAdmin }));
vi.mock("@/lib/api/config", () => ({ API_BASE_URL: "http://localhost:5000" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));

function renderSession(children: ReactNode = <div>App content</div>) {
  const store = configureStore({ reducer: { auth: authReducer } });
  const view = render(
    <Provider store={store}>
      <AuthSessionProvider>{children}</AuthSessionProvider>
    </Provider>,
  );
  return { ...view, store };
}

describe("AuthSessionProvider", () => {
  beforeEach(() => {
    window.localStorage.clear();
    mocks.getCurrentAdmin.mockReset();
    mocks.replace.mockReset();
    window.localStorage.setItem("admin_access_token", "old-token");
    window.localStorage.setItem("admin_email", "old@example.com");
    window.localStorage.setItem("dashboard-preference", "keep-me");
  });

  afterEach(() => cleanup());

  it("keeps the session during a server failure and retries with the saved token", async () => {
    mocks.getCurrentAdmin
      .mockRejectedValueOnce(new ApiError(503, null))
      .mockResolvedValueOnce({ email: "admin@example.com" });
    const { store } = renderSession();

    await screen.findByText("Unable to verify your session.");
    expect(window.localStorage.getItem("admin_access_token")).toBe("old-token");
    expect(window.localStorage.getItem("admin_email")).toBe("old@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await screen.findByText("App content");
    expect(mocks.getCurrentAdmin).toHaveBeenCalledTimes(2);
    expect(mocks.getCurrentAdmin).toHaveBeenLastCalledWith("old-token", expect.any(AbortSignal));
    expect(store.getState().auth.accessToken).toBe("old-token");
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("clears only auth state and opens login after verification fails", async () => {
    mocks.getCurrentAdmin.mockRejectedValue(new TypeError("Network unavailable"));
    const { store, unmount } = renderSession();

    await screen.findByText("Unable to verify your session.");
    fireEvent.click(screen.getByRole("button", { name: "Login Again" }));

    await waitFor(() => expect(mocks.replace).toHaveBeenCalledWith("/login"));
    expect(window.localStorage.getItem("admin_access_token")).toBeNull();
    expect(window.localStorage.getItem("admin_email")).toBeNull();
    expect(window.localStorage.getItem("dashboard-preference")).toBe("keep-me");
    expect(store.getState().auth).toEqual({ isAuthenticated: false, accessToken: null, email: null });
    unmount();

    renderSession();
    await screen.findByText("App content");
    expect(mocks.getCurrentAdmin).toHaveBeenCalledTimes(1);
  });

  it("clears an expired or invalid token returned as 401", async () => {
    mocks.getCurrentAdmin.mockRejectedValue(new ApiError(401, null));
    const { store } = renderSession();

    await screen.findByText("App content");
    expect(window.localStorage.getItem("admin_access_token")).toBeNull();
    expect(window.localStorage.getItem("admin_email")).toBeNull();
    expect(store.getState().auth.isAuthenticated).toBe(false);
  });

  it("keeps the saved session after a network failure", async () => {
    mocks.getCurrentAdmin.mockRejectedValue(new TypeError("Network unavailable"));
    const { store } = renderSession();

    await screen.findByText("Unable to verify your session.");
    expect(window.localStorage.getItem("admin_access_token")).toBe("old-token");
    expect(window.localStorage.getItem("admin_email")).toBe("old@example.com");
    expect(store.getState().auth.accessToken).toBeNull();
    expect(mocks.replace).not.toHaveBeenCalled();
  });

  it("does not restore credentials when an aborted verification resolves", async () => {
    let resolveAdmin!: (admin: { email: string }) => void;
    mocks.getCurrentAdmin.mockReturnValue(new Promise((resolve) => { resolveAdmin = resolve; }));
    const { store, unmount } = renderSession();
    const signal = mocks.getCurrentAdmin.mock.calls[0][1] as AbortSignal;

    unmount();
    expect(signal.aborted).toBe(true);
    await act(async () => { resolveAdmin({ email: "old@example.com" }); });

    expect(store.getState().auth.accessToken).toBeNull();
    expect(store.getState().auth.isAuthenticated).toBe(false);
  });

  it("rechecks a newer token instead of restoring a stale verification result", async () => {
    let resolveOld!: (admin: { email: string }) => void;
    mocks.getCurrentAdmin
      .mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }))
      .mockResolvedValueOnce({ email: "new@example.com" });
    const { store } = renderSession();

    setStoredToken("new-token");
    store.dispatch(setCredentials({ accessToken: "new-token", email: "new@example.com" }));
    await act(async () => { resolveOld({ email: "old@example.com" }); });

    await screen.findByText("App content");
    expect(mocks.getCurrentAdmin).toHaveBeenLastCalledWith("new-token", expect.any(AbortSignal));
    expect(store.getState().auth.accessToken).toBe("new-token");
  });

  it("does not clear a newer token when an old verification returns 401", async () => {
    let rejectOld!: (error: ApiError) => void;
    mocks.getCurrentAdmin
      .mockReturnValueOnce(new Promise((_, reject) => { rejectOld = reject; }))
      .mockResolvedValueOnce({ email: "new@example.com" });
    const { store } = renderSession();

    setStoredToken("new-token");
    store.dispatch(setCredentials({ accessToken: "new-token", email: "new@example.com" }));
    await act(async () => { rejectOld(new ApiError(401, null)); });

    await screen.findByText("App content");
    expect(mocks.getCurrentAdmin).toHaveBeenLastCalledWith("new-token", expect.any(AbortSignal));
    expect(window.localStorage.getItem("admin_access_token")).toBe("new-token");
    expect(store.getState().auth.accessToken).toBe("new-token");
  });

  it("opens the guest login view without redirecting back or verifying the old token", async () => {
    mocks.getCurrentAdmin.mockRejectedValue(new ApiError(503, null));
    renderSession(<GuestBoundary><div>Login form</div></GuestBoundary>);

    await screen.findByText("Unable to verify your session.");
    const loginAgain = screen.getByRole("button", { name: "Login Again" });
    fireEvent.click(loginAgain);
    fireEvent.click(loginAgain);

    await screen.findByText("Login form");
    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith("/login");
    expect(mocks.getCurrentAdmin).toHaveBeenCalledTimes(1);
    expect(window.localStorage.getItem("admin_access_token")).toBeNull();
  });
});
