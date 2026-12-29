# Secure OTP authentication deployment

## Configuration

The NestJS service on Render needs `OTP_HMAC_SECRET`: a new, independent 32-byte random value encoded as 64 hexadecimal characters. Generate it with `openssl rand -hex 32`. Store it only in Render's server-side environment. Keep `JWT_SECRET`, `JWT_EXPIRES`, `AUTH_ISSUER_SECRET`, and `MONGODB_URI` unchanged. The Next.js service on Vercel continues to use `AUTH_ISSUER_SECRET`, `BACKEND_URL`, `ADMIN_EMAILS`, `EMAIL_USER`, and `EMAIL_APP_PASSWORD`. Do not add `OTP_HMAC_SECRET` to Vercel or a `NEXT_PUBLIC_` variable.

MongoDB needs read/write access to `auth_otp_challenges` and `auth_otp_send_limits` in the existing database, plus permission to create indexes. No user-data migration or JWT rotation is needed. Mongoose declares TTL indexes on `expiresAt` for both collections and an email/creation index for challenges. Confirm these indexes exist after deployment. If the deployment role cannot create indexes, an administrator can run:

```javascript
db.auth_otp_challenges.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
db.auth_otp_challenges.createIndex({ email: 1, createdAt: -1 })
db.auth_otp_send_limits.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
```

Expiration is also checked in NestJS queries, so TTL cleanup timing does not extend code validity. The send-limit collection uses one atomic counter per email and ten-minute window, allowing up to ten sends per window. A resend on one challenge has a separate 60-second server-side cooldown.

## Coordinated release

1. Set `OTP_HMAC_SECRET` on Render and verify the existing MongoDB connection and index permissions.
2. Deploy the NestJS backend. It immediately closes email-only `/auth/login`; the old frontend cannot complete a **new** login during the brief gap. Existing JWTs remain valid because signing and verification settings are unchanged.
3. Deploy the Next.js frontend promptly. Keep both deployments ready before beginning to minimize the login gap.
4. Confirm the Render app is healthy and the three indexes above exist. Confirm Vercel's existing server-only issuer secret still matches Render's.

Do not redeploy an old frontend against the strict backend: its browser-generated OTP contract cannot log in. A rollback should use the prior backend and frontend together only after assessing the former email-only issuance vulnerability; leave the strict backend in place if possible and fix forward. Do not delete challenge collections or existing JWTs during rollback.

## Verification

- POST `/auth/login` with only an email and the issuer header must return 400. Without the issuer header, a complete request must return 403. Never send the issuer secret from a browser.
- Request an OTP from the dashboard. Its `/api/auth/send-otp` response must contain an opaque `challengeId`, never the code. Verify the email arrives. A wrong code must return 401 and a correct code must enter the dashboard. Reusing the same code and challenge ID must return 401.
- Open two independent browsers with the same authorized Gmail address. Request separate challenges, complete both logins, and confirm both dashboards work. Log out of one browser and confirm the other still works. Resend on one browser and confirm the other's pending code still works.
- Test a predeployment JWT against `/auth/me`; it should still return 200 until its original expiry. An expired JWT should return 401 and the frontend's Login Again action should clear only that browser's auth storage.
- Confirm a transient Render/MongoDB/SMTP outage yields a recoverable error and no JWT. If JWT issuance fails after OTP consumption, request a new code; the consumed code cannot be retried.

Never place real OTPs, issuer secrets, JWTs, or the HMAC key in deployment logs or support tickets.
