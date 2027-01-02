// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StrictMode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getCurrentAdmin } from "@/lib/api/auth";
import { authMessages } from "@/lib/auth/messages";

const { replace, setStoredToken, setStoredEmail, dispatch } = vi.hoisted(() => ({
  replace: vi.fn(), setStoredToken: vi.fn(), setStoredEmail: vi.fn(), dispatch: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/api/config", () => ({ API_BASE_URL: "https://backend.example" }));
vi.mock("@/lib/auth/storage", () => ({ setStoredToken, setStoredEmail }));
vi.mock("@/store/hooks", () => ({ useAppDispatch: () => dispatch }));
import { LoginForm } from "./LoginForm";

const challengeId = "123e4567-e89b-42d3-a456-426614174000";
const fetchMock = vi.fn<typeof fetch>();
const log = vi.fn();
const response = (body: object, status = 200, id: string = crypto.randomUUID()) =>
  Response.json(body, { status, headers: { "X-Request-ID": id } });
const submitted = (index: number) => JSON.parse(String(fetchMock.mock.calls[index][1]?.body));

function submit(email = "admin@example.com") {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: "Send OTP" }));
}

describe("LoginForm", () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(log);
    fetchMock.mockReset().mockImplementation(async () => response({ message: "sent", challengeId }));
  });
  it("submits the server challenge and entered OTP, then stores JWT and opens dashboard", async () => {
    const sendId = crypto.randomUUID(), loginId = crypto.randomUUID();
    fetchMock.mockResolvedValueOnce(response({ challengeId }, 200, sendId))
      .mockResolvedValueOnce(response({ token: "test-token", admin: { email: "admin@example.com" } }, 200, loginId));
    render(<LoginForm />);
    await act(async () => submit("ADMIN@example.com"));
    expect(submitted(0)).toEqual({ email: "admin@example.com" });
    fireEvent.change(await screen.findByLabelText("OTP"), { target: { value: "000123" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Verify OTP" })); });
    expect(fetchMock.mock.calls.map(call => call[0])).toEqual(["/api/auth/send-otp", "/api/auth/login"]);
    expect(submitted(1)).toEqual({ email: "admin@example.com", challengeId, otp: "000123" });
    expect(setStoredToken).toHaveBeenCalledWith("test-token");
    expect(setStoredEmail).toHaveBeenCalledWith("admin@example.com");
    expect(replace).toHaveBeenCalledWith("/");
    const events = log.mock.calls.map(([line]) => JSON.parse(line));
    const actionId = events.find(row => row.event === "auth.otp.send.started").actionId;
    expect(events).toContainEqual(expect.objectContaining({ event: "auth.otp.send.completed", actionId, requestId: sendId }));
    expect(events).toContainEqual(expect.objectContaining({ event: "auth.session.created", requestId: loginId }));
    expect(JSON.stringify(events)).not.toMatch(/admin@example|test-token|000123/);
  });

  it("sends only one request for rapid repeated clicks", async () => {
    let complete!: (value: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    render(<StrictMode><LoginForm /></StrictMode>);
    const button = screen.getByRole<HTMLButtonElement>("button", { name: "Send OTP" });
    submit();
    fireEvent.click(button);
    fireEvent.submit(button.form!);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);
    complete(response({ challengeId }));
    await screen.findByLabelText("OTP");
  });

  it("does not reuse a challenge after changing the email", async () => {
    render(<LoginForm />);
    await act(async () => submit());
    fireEvent.click(screen.getByRole("button", { name: "Change email" }));
    await act(async () => submit("other@example.com"));
    expect(submitted(1)).toEqual({ email: "other@example.com" });
  });

  it("honors the initial cooldown and the remaining delay on a rejected resend", async () => {
    vi.useFakeTimers();
    render(<LoginForm />);
    await act(async () => submit());
    const resend = screen.getByRole<HTMLButtonElement>("button", { name: /Resend OTP/ });
    act(() => { vi.advanceTimersByTime(59_000); });
    expect(resend.disabled).toBe(true);
    fireEvent.click(resend);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1_000); });
    fetchMock.mockResolvedValueOnce(response({ code: "OTP_RESEND_COOLDOWN", retryAfterSeconds: 3 }, 429));
    await act(async () => { fireEvent.click(resend); });
    expect(screen.getByRole("alert").textContent).toBe(authMessages.OTP_RESEND_COOLDOWN);
    expect(resend.disabled).toBe(true);
    act(() => { vi.advanceTimersByTime(3_000); });
    expect(resend.disabled).toBe(false);
    await act(async () => { fireEvent.click(resend); });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(submitted(2)).toEqual({ email: "admin@example.com", challengeId });
    expect(resend.disabled).toBe(true);
  });

  it.each([
    [429, "OTP_SEND_LIMIT_EXCEEDED", authMessages.OTP_SEND_LIMIT_EXCEEDED],
    [429, "sensitive", authMessages.AUTH_UPSTREAM_RATE_LIMITED],
    [503, "OTP_SEND_LIMIT_EXCEEDED", authMessages.AUTH_SERVICE_UNAVAILABLE],
    [200, "sensitive", authMessages.AUTH_SERVICE_UNAVAILABLE],
  ] as const)("handles HTTP %i with code %s without exposing upstream text or retrying", async (status, code, message) => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValueOnce(response({ code, message: "sensitive" }, status));
    render(<StrictMode><LoginForm /></StrictMode>);
    await act(async () => submit());
    expect(screen.getByRole("alert").textContent).toBe(message);
    act(() => { vi.advanceTimersByTime(610_000); });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).not.toContain("sensitive");
  });

  it("correlates a direct session check with a UUID without logging credentials", async () => {
    fetchMock.mockImplementationOnce(async (_url, options) => {
      const id = new Headers(options?.headers).get("X-Request-ID");
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      return response({ email: "admin@example.com" }, 200, id!);
    });
    await getCurrentAdmin("test-token");
    const events = log.mock.calls.map(([line]) => JSON.parse(line));
    expect(events[0].requestId).toBe(events[1].requestId);
    expect(JSON.stringify(events)).not.toMatch(/test-token|admin@example/);
  });
});
