// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const { sendOtp, login, replace, setStoredToken, setStoredEmail, dispatch } = vi.hoisted(() => ({
  sendOtp: vi.fn(), login: vi.fn(), replace: vi.fn(), setStoredToken: vi.fn(), setStoredEmail: vi.fn(), dispatch: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/api/auth", () => ({ sendOtp, login }));
vi.mock("@/lib/api/client", () => ({ ApiError: class ApiError extends Error { constructor(public status: number) { super(); } } }));
vi.mock("@/lib/auth/storage", () => ({ setStoredToken, setStoredEmail }));
vi.mock("@/store/hooks", () => ({ useAppDispatch: () => dispatch }));
import { LoginForm } from "./LoginForm";

describe("LoginForm", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sendOtp.mockResolvedValue({ message: "sent", challengeId: "123e4567-e89b-42d3-a456-426614174000" });
    login.mockResolvedValue({ token: "jwt", admin: { email: "admin@example.com" } });
  });
  it("submits the server challenge and entered OTP, then stores JWT and opens dashboard", async () => {
    render(<LoginForm />);
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ADMIN@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
    await waitFor(() => expect(sendOtp).toHaveBeenCalledWith("admin@example.com", undefined));
    fireEvent.change(await screen.findByLabelText("OTP"), { target: { value: "000123" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify OTP" }));
    await waitFor(() => expect(login).toHaveBeenCalledWith("admin@example.com", "123e4567-e89b-42d3-a456-426614174000", "000123"));
    expect(setStoredToken).toHaveBeenCalledWith("jwt");
    expect(setStoredEmail).toHaveBeenCalledWith("admin@example.com");
    expect(replace).toHaveBeenCalledWith("/");
  });
});
