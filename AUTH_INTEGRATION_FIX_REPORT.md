# Admin OTP authentication integration fix

## Confirmed root cause

The client generated and checked OTPs in the browser, then sent only an email to NestJS `/auth/login`. The server requires `email`, a UUID `challengeId`, and a six-digit string `otp`, so the old request failed validation. Browser verification also bypassed the server's challenge lifecycle.

## Files modified

- `lib/server/auth/backend.ts`, `lib/server/auth/backend.test.ts`, `lib/server/auth/validation.ts`
- `app/api/auth/send-otp/route.ts`, `app/api/auth/send-otp/route.test.ts`
- `app/api/auth/login/route.ts`, `app/api/auth/login/route.test.ts`
- `lib/api/auth.ts`, `components/auth/LoginForm.tsx`
- `components/auth/LoginForm.test.tsx`
- Removed `lib/auth/otp.ts` and `lib/auth/otp.test.ts` (obsolete browser OTP logic)

## Authentication flow

Old: Browser generated an OTP with `Math.random()`, emailed it through Next.js, checked it locally, and called login with only the email.

New: Next.js generates a six-digit OTP with `crypto.randomInt`, registers it with NestJS, and emails it. The browser retains only the challenge ID and submits the entered OTP to Next.js. Next.js checks the admin allowlist and forwards all three fields to NestJS. A JWT reaches the browser only after NestJS verifies and consumes the challenge. Resends use the existing challenge ID; NestJS enforces cooldown and send limits. An SMTP failure triggers challenge cancellation.

## Verification

- `npm test`: 14 files, 85 tests passed.
- `npm run lint`: passed with four pre-existing warnings in `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`.
- `npx tsc --noEmit`: passed.
- `npm run build`: passed; Next.js compiled, type-checked, and generated all pages.

## Required environment variables

Set `ADMIN_EMAILS`, `BACKEND_URL`, `AUTH_ISSUER_SECRET`, `EMAIL_USER`, and `EMAIL_APP_PASSWORD` in the Next.js deployment. `BACKEND_URL` must point to the NestJS service. `AUTH_ISSUER_SECRET` must match the backend issuer secret. Keep these server-only; do not use a `NEXT_PUBLIC_` prefix.

## Deployment steps

1. Configure the above variables in the Vercel project for each target environment.
2. Confirm the NestJS deployment has its challenge endpoints and required OTP storage/configuration.
3. Deploy the client after review, then request an OTP, resend after cooldown, sign in, and verify dashboard navigation in the target environment.

## Remaining risks and blockers

- SMTP delivery and production backend connectivity require deployment-environment smoke testing.
- Cancellation after an SMTP failure is best effort if the backend is also unavailable; any remaining challenge expires on the backend.
- The frontend receives the same backend 401 for incorrect, expired, consumed, or exhausted challenges, so it presents a combined message and allows a fresh request.
