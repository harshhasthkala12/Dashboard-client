"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { login, sendOtp } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { setStoredEmail, setStoredToken } from "@/lib/auth/storage";
import { useAppDispatch } from "@/store/hooks";
import { setCredentials } from "@/store/slices/authSlice";

type LoginStep = "email" | "otp";

function requestErrorMessage(error: unknown) {
  if (error instanceof ApiError && error.status === 400) return "Please enter a valid email address.";
  if (error instanceof ApiError && error.status === 429) return "Sign-in is temporarily rate limited. Please wait and try again.";
  return "Something went wrong. Please try again.";
}

export function LoginForm() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [step, setStep] = useState<LoginStep>("email");
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  async function requestOtp(normalizedEmail: string) {
    let response;
    try {
      response = await sendOtp(normalizedEmail, challengeId || undefined);
    } catch (requestError) {
      if (!(requestError instanceof ApiError && requestError.status === 401 && challengeId)) throw requestError;
      response = await sendOtp(normalizedEmail);
    }
    setEmail(normalizedEmail);
    setChallengeId(response.challengeId);
    setEnteredOtp("");
    setStep("otp");
    setCooldown(60);
  }

  async function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !event.currentTarget.checkValidity()) {
      setError("Please enter a valid email address.");
      return;
    }
    setLoading(true);
    setError(null);
    try { await requestOtp(normalizedEmail); }
    catch (requestError) { setError(requestErrorMessage(requestError)); }
    finally { setLoading(false); }
  }

  async function handleResendOtp() {
    if (loading || cooldown > 0) return;
    setLoading(true);
    setError(null);
    try { await requestOtp(email); }
    catch (requestError) { setError(requestErrorMessage(requestError)); }
    finally { setLoading(false); }
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(enteredOtp)) {
      setError("Invalid OTP");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await login(email, challengeId, enteredOtp);
      setStoredToken(response.token);
      setStoredEmail(response.admin.email);
      dispatch(setCredentials({ accessToken: response.token, email: response.admin.email }));
      router.replace("/");
    } catch (loginError) {
      setError(loginError instanceof ApiError && loginError.status === 401
        ? "Invalid or expired OTP. Please request a new OTP if needed."
        : requestErrorMessage(loginError));
      if (loginError instanceof ApiError && loginError.status === 502) {
        setChallengeId("");
        setCooldown(0);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleChangeEmail() {
    setStep("email");
    setChallengeId("");
    setEnteredOtp("");
    setError(null);
  }

  return (
    <form onSubmit={step === "email" ? handleSendOtp : handleVerifyOtp} noValidate>
      <Input id="email" name="email" type="email" label="Email address" placeholder="admin@example.com"
        autoComplete="email" required readOnly={step === "otp"} value={email}
        onChange={(event) => setEmail(event.target.value)}
        helperText={step === "otp" ? "The OTP was sent to this address." : "Use your administrator email address."} />

      {step === "otp" && <div className="mt-4">
        <Input id="otp" name="otp" type="text" label="OTP" placeholder="123456" autoComplete="one-time-code"
          inputMode="numeric" maxLength={6} required value={enteredOtp}
          onChange={(event) => { setEnteredOtp(event.target.value); setError(null); }} />
      </div>}

      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}

      <Button type="submit" className="mt-5 w-full" disabled={loading}>
        {loading ? (step === "email" ? "Sending OTP…" : "Verifying…") : step === "email" ? "Send OTP" : "Verify OTP"}
      </Button>

      {step === "otp" && <div className="mt-3 text-center text-sm">
        <span className="text-muted">Didn&apos;t receive it? </span>
        <button type="button" className="font-medium text-primary disabled:text-muted"
          disabled={loading || cooldown > 0} onClick={handleResendOtp}>
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
        </button>
        <button type="button" className="mt-2 block w-full rounded-md py-2 font-medium text-primary"
          disabled={loading} onClick={handleChangeEmail}>Change email</button>
      </div>}
    </form>
  );
}
