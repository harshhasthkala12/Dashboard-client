"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { login, sendOtp } from "@/lib/api/auth";
import { authFailure } from "@/lib/auth/failure";
import { authMessages } from "@/lib/auth/messages";
import { logAuth, newAuthAction } from "@/lib/auth/trace";
import { setStoredEmail, setStoredToken } from "@/lib/auth/storage";
import { useAppDispatch } from "@/store/hooks";
import { setCredentials } from "@/store/slices/authSlice";

type LoginStep = "email" | "otp";

export function LoginForm() {
  const inFlight = useRef(false);
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [step, setStep] = useState<LoginStep>("email");
  const [email, setEmail] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [enteredOtp, setEnteredOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => { logAuth("auth.login.initialized", newAuthAction()); }, []);

  const coolingDown = cooldown > 0;
  useEffect(() => {
    if (!coolingDown) return;
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [coolingDown]);

  async function requestOtp(normalizedEmail: string, existingChallengeId?: string) {
    if (inFlight.current || (existingChallengeId && coolingDown)) return;
    const action = newAuthAction();
    const stage = existingChallengeId ? "resend" : "send";
    inFlight.current = true;
    setLoading(true);
    setError(null);
    logAuth("auth.login.submitted", action, { stage });
    logAuth(existingChallengeId ? "auth.otp.resend.started" : "auth.otp.send.started", action);
    try {
      const response = await sendOtp(normalizedEmail, existingChallengeId, action);
      setEmail(normalizedEmail);
      setChallengeId(response.challengeId);
      setEnteredOtp("");
      setStep("otp");
      setCooldown(60);
      logAuth(existingChallengeId ? "auth.otp.resend.completed" : "auth.otp.send.completed", action);
    } catch (error) {
      const failure = authFailure(error);
      if (existingChallengeId && failure.status === 401) handleChangeEmail();
      if (existingChallengeId && failure.status === 429) {
        setCooldown(failure.retryAfterSeconds ?? (failure.code === "OTP_RESEND_COOLDOWN" ? 60 : 0));
      }
      setError(authMessages[failure.code]);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  function handleSendOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !event.currentTarget.checkValidity()) {
      logAuth("auth.login.validation.failed", newAuthAction(), { stage: "send", code: "AUTH_INVALID_REQUEST" });
      setError("Please enter a valid email address.");
      return;
    }
    void requestOtp(normalizedEmail);
  }

  async function handleVerifyOtp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const action = newAuthAction();
    if (!/^\d{6}$/.test(enteredOtp)) {
      logAuth("auth.login.validation.failed", action, { stage: "verify", code: "AUTH_INVALID_REQUEST" });
      setError("Invalid OTP");
      return;
    }
    inFlight.current = true;
    logAuth("auth.login.submitted", action, { stage: "verify" });
    logAuth("auth.otp.verify.started", action);
    setLoading(true);
    setError(null);
    try {
      const response = await login(email, challengeId, enteredOtp, action);
      logAuth("auth.otp.verify.success", action);
      setStoredToken(response.token);
      setStoredEmail(response.admin.email);
      dispatch(setCredentials({ accessToken: response.token, email: response.admin.email }));
      logAuth("auth.session.created", action);
      router.replace("/");
    } catch (loginError) {
      const failure = authFailure(loginError);
      logAuth("auth.login.failed", action, failure);
      if (failure.code === "OTP_CHALLENGE_EXPIRED" || failure.code === "OTP_ATTEMPTS_EXHAUSTED") handleChangeEmail();
      setError(authMessages[failure.code]);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }

  function handleChangeEmail() {
    setStep("email");
    setChallengeId("");
    setCooldown(0);
    setEnteredOtp("");
    setError(null);
  }

  return (
    <form onSubmit={step === "email" ? handleSendOtp : handleVerifyOtp} noValidate>
      <Input id="email" name="email" type="email" label="Email address" placeholder="admin@example.com"
        autoComplete="email" required readOnly={loading || step === "otp"} value={email}
        onChange={(event) => { setEmail(event.target.value); setError(null); }}
        helperText={step === "otp" ? "The OTP was sent to this address." : "Use your administrator email address."} />

      {step === "otp" && <div className="mt-4">
        <Input id="otp" name="otp" type="text" label="OTP" placeholder="123456" autoComplete="one-time-code"
          inputMode="numeric" maxLength={6} required readOnly={loading} value={enteredOtp}
          onChange={(event) => { setEnteredOtp(event.target.value); setError(null); }} />
      </div>}

      {error && <p role="alert" className="mt-4 text-sm text-danger">{error}</p>}

      <Button type="submit" className="mt-5 w-full" disabled={loading}>
        {loading ? (step === "email" ? "Sending OTP…" : "Verifying…") : step === "email" ? "Send OTP" : "Verify OTP"}
      </Button>

      {step === "otp" && <div className="mt-3 text-center text-sm">
        <span className="text-muted">Didn&apos;t receive it? </span>
        <button type="button" className="font-medium text-primary disabled:text-muted"
          disabled={loading || coolingDown} onClick={() => requestOtp(email, challengeId)}>
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
        </button>
        <button type="button" className="mt-2 block w-full rounded-md py-2 font-medium text-primary"
          disabled={loading} onClick={handleChangeEmail}>Change email</button>
      </div>}
    </form>
  );
}
