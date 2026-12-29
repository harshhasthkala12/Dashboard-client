// @vitest-environment jsdom

import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import authReducer from "@/store/slices/authSlice";

const mocks = vi.hoisted(() => ({ sendOtp: vi.fn(), login: vi.fn(), replace: vi.fn() }));
vi.mock("@/lib/api/auth", () => ({ sendOtp: mocks.sendOtp, login: mocks.login }));
vi.mock("@/lib/api/config", () => ({ API_BASE_URL: "http://localhost:5000" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));

import { ApiError } from "@/lib/api/client";
import { LoginForm } from "./LoginForm";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("explains a rate-limited token request without changing the browser session", async () => {
  mocks.sendOtp.mockResolvedValue({ message: "OTP sent", challengeId: "challenge" });
  mocks.login.mockRejectedValue(new ApiError(429, null));
  const store = configureStore({ reducer: { auth: authReducer } });
  render(<Provider store={store}><LoginForm /></Provider>);

  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "admin@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
  await screen.findByLabelText("OTP");
  fireEvent.change(screen.getByLabelText("OTP"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));

  expect((await screen.findByRole("alert")).textContent).toBe("Sign-in is temporarily rate limited. Please wait and try again.");
  expect(store.getState().auth.isAuthenticated).toBe(false);
  expect(mocks.replace).not.toHaveBeenCalled();
});

it("submits the entered OTP with its challenge and stores only the returned JWT", async () => {
  mocks.sendOtp.mockResolvedValue({ message: "OTP sent", challengeId: "device-a-challenge" });
  mocks.login.mockResolvedValue({ token: "new-jwt", admin: { email: "admin@example.com" } });
  const store = configureStore({ reducer: { auth: authReducer } });
  render(<Provider store={store}><LoginForm /></Provider>);

  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ADMIN@example.com" } });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
  await screen.findByLabelText("OTP");
  expect(mocks.sendOtp).toHaveBeenCalledWith("admin@example.com", undefined);
  fireEvent.change(screen.getByLabelText("OTP"), { target: { value: "123456" } });
  fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
  await screen.findByRole("button", { name: "Verify OTP" });
  expect(mocks.login).toHaveBeenCalledWith("admin@example.com", "device-a-challenge", "123456");
  expect(store.getState().auth.accessToken).toBe("new-jwt");
  expect(mocks.replace).toHaveBeenCalledWith("/");
});
