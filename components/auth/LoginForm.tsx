"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { sendOtp, verifyOtp } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { setStoredEmail, setStoredToken } from "@/lib/auth/storage";
import { useAppDispatch } from "@/store/hooks";
import { setCredentials } from "@/store/slices/authSlice";

type LoginStep = "email" | "otp";
type PendingRequest = "send" | "verify" | null;

function getErrorMessage(error: unknown, action: "send" | "verify") {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please try again.";
  }

  const data = error.data as { message?: string | string[] } | string | null;
  const message =
    typeof data === "string"
      ? data
      : typeof data?.message === "string"
        ? data.message
        : undefined;

  if (error.status === 403) {
    return "This email is not authorized.";
  }

  if (message === "Invalid OTP") {
    return "Invalid OTP. Please try again.";
  }

  if (message === "OTP expired") {
    return "OTP expired. Please request a new OTP.";
  }

  if (error.status === 400) {
    return action === "send"
      ? "Please enter a valid email address."
      : "Please check the email and OTP, then try again.";
  }

  return "Something went wrong. Please try again.";
}

export function LoginForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [step, setStep] = useState<LoginStep>("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [pendingRequest, setPendingRequest] = useState<PendingRequest>(null);
  const [error, setError] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | undefined>();
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pendingRequest) return;

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !event.currentTarget.checkValidity()) {
      setError("Please enter a valid email address.");
      return;
    }

    setPendingRequest("send");
    setError(null);
    setSuccessMessage(null);

    try {
      const response = await sendOtp(normalizedEmail);
      setEmail(normalizedEmail);
      setStep("otp");
      setSuccessMessage(response.message);
    } catch (requestError) {
      setError(getErrorMessage(requestError, "send"));
    } finally {
      setPendingRequest(null);
    }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pendingRequest) return;

    if (!/^\d{6}$/.test(otp)) {
      setOtpError("Enter the six-digit numeric OTP.");
      return;
    }

    setPendingRequest("verify");
    setError(null);
    setOtpError(undefined);

    try {
      const response = await verifyOtp(email, otp);
      setStoredToken(response.token);
      setStoredEmail(response.admin.email);
      dispatch(
        setCredentials({
          accessToken: response.token,
          email: response.admin.email,
        }),
      );
      router.replace("/");
    } catch (requestError) {
      setError(getErrorMessage(requestError, "verify"));
    } finally {
      setPendingRequest(null);
    }
  }

  function handleChangeEmail() {
    setStep("email");
    setOtp("");
    setError(null);
    setOtpError(undefined);
    setSuccessMessage(null);
  }

  return (
    <form onSubmit={step === "email" ? handleSendOtp : handleVerifyOtp} noValidate>
      <Input
        id="email"
        name="email"
        type="email"
        label="Email address"
        placeholder="admin@example.com"
        autoComplete="email"
        required
        readOnly={step === "otp"}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        helperText={
          step === "otp"
            ? "The OTP was sent to this address."
            : "Use your administrator email address."
        }
      />

      {step === "otp" && (
        <div className="mt-4">
          <Input
            id="otp"
            name="otp"
            type="text"
            label="OTP"
            placeholder="123456"
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            required
            value={otp}
            error={otpError}
            onChange={(event) => {
              setOtp(event.target.value);
              setOtpError(undefined);
            }}
          />
        </div>
      )}

      {successMessage && (
        <p role="status" className="mt-4 text-sm text-success">
          {successMessage}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      <Button
        type="submit"
        className="mt-5 w-full"
        disabled={pendingRequest !== null}
      >
        {pendingRequest === "send"
          ? "Sending OTP…"
          : pendingRequest === "verify"
            ? "Verifying…"
            : step === "email"
              ? "Send OTP"
              : "Verify OTP"}
      </Button>

      {step === "otp" && (
        <button
          type="button"
          className="mt-3 w-full rounded-md py-2 text-sm font-medium text-primary transition-colors hover:text-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50"
          disabled={pendingRequest !== null}
          onClick={handleChangeEmail}
        >
          Change email
        </button>
      )}
    </form>
  );
}
