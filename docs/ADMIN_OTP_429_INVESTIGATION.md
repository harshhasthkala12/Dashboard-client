# Admin OTP 429 investigation

The original backend reproduced the exact 429 after ten failed deliveries for one normalized email in one fixed window. That reproduction does not explain a first request for another email or a block lasting across windows. Identifying the source of that incident requires a correlated production request or historical provider logs.

## Evidence

* Both local Git remotes resolve to the requested Dashboard repositories. The frontend checkout was on `fix-login` at `5ac0ce1`. Its tree matched `origin/main` at `1a25e1f`. The backend was on `6370594`. GitHub reported successful Vercel checks. Those checks do not identify the active production revision or its runtime configuration.
* Both configured frontend URL variables resolved to `dashboard-fumm.onrender.com` locally. A read of the configured service's public OpenAPI schema showed challenge, cancel, login and me. It did not advertise the new completion endpoint. No production OTP or email was sent.
* Read-only inspection of the database configured by the server checkout found zero documents in both OTP collections at the time of inspection. The counter had the default unique `_id` and the `expiresAt` TTL with `expireAfterSeconds: 0`. Challenges also had the expected nonunique email/creation index. No unexpected unique index was found. The active Render database and historical counts could not be inferred from this snapshot.
* On isolated MongoDB 8.2.6 with Mongoose 9.9.1, the original first upsert returned count 1. Ten repetitions of the original create and cancel sequence left zero challenges and count 10. The next conditional upsert could not match the full counter, collided with its existing primary key, then retried without upsert and returned null. NestJS raised the exact reported 429. A second email in that window and the original email at the following boundary both succeeded.
* The existing Next.js helper discarded the error body. The API route and form each collapsed distinct 429s. A provider 429, a genuine quota limit, a cooldown, an unexpected null result or a resend race could therefore look alike. No independent global application throttler, proxy rewrite, OTP effect, automatic send retry or extra submit handler was found. External infrastructure remains outside that code inspection.

## Behavior and fixes

1. The browser posts to the same-origin Next.js auth API. A synchronous lock protects send, resend and verification before React can re-render. The form disables controls during work, respects the server's remaining cooldown and clears the challenge when changing email. Direct session restoration uses the public backend URL and a bearer token.
2. Next.js checks `ADMIN_EMAILS` on send and login. An unlisted email receives a synthetic challenge on send without reaching MongoDB or SMTP. A fresh initial request does not look up an old challenge. Only a resend supplies an existing ID. Login and resend both bind ID and email.
3. The server retains the five-minute challenge lifetime, 60-second cooldown, ten sends per fixed ten-minute window and five wrong guesses per challenge. The counter key is HMAC-SHA256 under `OTP_HMAC_SECRET` over `send:<normalized email>:<floor(unix milliseconds / 600000)>`. Documents expire at the end of the following window. A new window selects a new ID regardless of TTL cleanup lag. Instances with the same database and HMAC key intentionally share the same quota.
4. Reservations increment the count and record a random receipt atomically. Duplicate primary keys retry once without upsert. Exhaustion requires observing a full counter. A missing or inconsistent counter is logged as a storage failure. The service compensates for a failed challenge write and losing resend races.
5. After SMTP acceptance, Next.js confirms delivery with a server-only receipt. Failure cancels exactly that generation. MongoDB permits only one outcome. Refunds require a positive count and remove the receipt when decrementing. Duplicate cancellation cannot subtract another delivery. A failed resend restores the previous digest, timestamps and attempt count. Only settlement can retry once. A worker crash, ambiguous response or unavailable cleanup endpoint can leave a reservation charged until the next window. An accepted email is never refunded because confirmation was lost. SMTP acceptance does not confirm inbox delivery.
6. Verification rejects unconfirmed, consumed, expired or exhausted challenges. Atomic writes bind wrong attempts and consumption to the observed digest and reservation. Only one concurrent correct verification can sign a JWT. Passport checks signature, expiry and matching subject/email claims. The existing local storage and Redux session is restored by `GET /auth/me`. Logout clears local credentials. Existing JWTs are not centrally revoked.

## Trace a production failure

Capture the request time, response status, public code, `X-Request-ID` and `Retry-After` from the browser Network panel. Exclude request bodies, tokens and authorization headers. Look up the ID first in Next.js logs, then NestJS. Browser actions use an action ID before the server assigns the request ID. The completion log links both. A direct `/auth/me` request gets a browser UUID. A send and its server-only delivery callback share the boundary ID.

| Observation | Interpretation |
| --- | --- |
| No Next.js receipt or boundary ID | Check the deployed frontend revision and Vercel routing or protection logs. |
| `auth.otp.send.skipped` | The normalized email did not pass the active allowlist. No backend request was made. |
| `AUTH_UPSTREAM_RATE_LIMITED` | No recognized OTP reason was returned. Check the backend origin, request ID echo, active revision, upstream logs and response type. A missing echo alone cannot identify a proxy. |
| `OTP_RESEND_COOLDOWN` | Existing challenge was resent too soon. Inspect the remaining seconds. |
| `OTP_SEND_LIMIT_EXCEEDED` | Verify count, limit, window, email hash, bucket, instance and database tag in `auth.otp.rate_limit.blocked`. Correlate earlier creates, delivery outcomes and refunds. |
| `OTP_RESEND_CONFLICT` | A pending or concurrent update changed the challenge. Returned as HTTP 409. |
| `OTP_LIMIT_STATE_UNEXPECTED` in server logs | Check counter shape and database writes. The browser receives a safe 503. |
| `auth.backend.contract.failed` | Check for an older backend or a misrouted API. |
| `auth.otp.email.failed` | Correlate SMTP response code with cancellation and `auth.otp.rate_limit.released`. Investigate any `cancel_failed` or `confirm_failed` event. |

JSON events also cover `auth.request.received/completed/failed`, `auth.login.initialized/submitted`, `auth.client.request.*`, `auth.backend.request.*`, `auth.otp.generated`, `auth.otp.send.*`, `auth.otp.resend.*`, `auth.otp.challenge.*`, `auth.otp.rate_limit.*`, `auth.otp.email.*`, `auth.otp.verify.*`, `auth.jwt.*`, `auth.session.*`, `auth.route.*` and `auth.logout`. The servers compute matching domain-separated email HMACs with the shared issuer secret. Logs retain safe stack frames and controlled messages and omit raw exception text and sensitive payloads.

## Verification

| Check | Result |
| --- | --- |
| Frontend `npm test -- --reporter=dot --silent --maxWorkers=1 --testTimeout=15000` | 98 passed across 14 files. A parallel run under load hit four test timeouts. |
| Frontend `npm run build` and TypeScript | Passed, 19 pages generated. |
| Frontend `npm run lint` | Zero errors. Four existing unused variable warnings in the modernize hook. |
| Backend `npm run build` and focused ESLint | Passed. |
| Backend `npm test -- --runInBand --silent modules/auth` with `OTP_TEST_MONGO_PORT` | 22 passed, including 16 endpoint tests and 6 real MongoDB tests. |
| Backend full Jest run with local MongoDB | 253 passed, 4 failed before the last two MongoDB cases were added. The earlier run also failed the same four cases. The orders mock lacks `listIndexes`. Category tests have stale child-array expectations and a missing query `select` method. The affected modules were outside the auth changes. |
| Local Next.js to NestJS HTTP smoke test with real MongoDB and simulated SMTP | Send 200, immediate resend 429, wrong code 401, login 200, guarded session 200, replay 401 and SMTP failure 503 with refund. Eight backend HTTP calls echoed the expected IDs. All 93 captured log entries passed the sensitive-value scan. |

The original and fixed runs used isolated local databases. The fixed tests cover ten consecutive failed deliveries followed by a successful eleventh send, twelve simultaneous sends with exactly ten accepted, separate normalized identities, next-window rollover, refund replay, concurrent resend rollback and competing delivery outcomes. No production records were modified.

## Files reviewed and changed

Paths are relative to the indicated checkout. All changed files were reviewed as part of this investigation.

| Checkout | Modified or added |
| --- | --- |
| Client routes | `app/api/auth/{send-otp,login}/route.ts` and both `route.test.ts` files |
| Client server utilities | `lib/server/auth/{backend,backend.test,config,log,mailer,mailer.test}.ts` |
| Browser | `components/auth/{AuthBoundary,AuthSessionProvider,GuestBoundary,LoginForm,LoginForm.test}.tsx`, `components/layout/DashboardShell.tsx`, `lib/api/{auth,client}.ts`, `lib/auth/{failure,messages,storage,trace}.ts` |
| Client documentation | `docs/ADMIN_OTP_429_INVESTIGATION.md` |
| Server | `package.json`, `src/main.ts`, `src/modules/reviews/review-auth.guard.ts`, `docs/authentication.md` |
| Server under `src/modules/auth/` | `auth.controller.ts`, `auth.service.ts`, `auth.e2e-spec.ts`, `otp-mongo.spec.ts`, `auth-log.ts`, `auth-observability.middleware.ts`, `auth-exception.filter.ts`, `dto/create-challenge.dto.ts`, `guards/jwt-auth.guard.ts`, `strategies/jwt.strategy.ts`, `schemas/otp-challenge.schema.ts` |

Additional inspection covered client `app/login/page.tsx`, `next.config.ts`, `lib/api/config.ts`, `lib/server/auth/validation.ts`, `store/slices/authSlice.ts`, old integration notes and package configuration. The backend review covered `src/app.module.ts`, `src/config/{configuration,env.validation}.ts`, `src/modules/auth/{auth.module,dto/login.dto}.ts`, guarded controller registrations, product and hamper exception filters, test configuration, and the installed Mongoose update behavior. Environment files and examples were checked without printing secret values. The existing move of `AUTH_INTEGRATION_FIX_REPORT.md` was left intact.

## Deployment verification

Deploy the backend and frontend as a coordinated release. New challenges require issuer-only confirmation, and the updated client requires a receipt. Verify the backend revision and `/auth/challenge/complete` availability before routing users to the new client. Avoid serving mixed versions. No package installation, data reset or new production environment variable is needed.

* Check `BACKEND_URL` at runtime and `NEXT_PUBLIC_API_URL` at frontend build time. Locally they matched. Confirm the production CORS origin. The local allowlist had two entries and the issuer secrets matched across local files.
* Check `ADMIN_EMAILS`, `EMAIL_USER`, `EMAIL_APP_PASSWORD` and `AUTH_ISSUER_SECRET` on the frontend. Keep all except the public API URL server-only.
* Check `MONGODB_URI`, `AUTH_ISSUER_SECRET`, `OTP_HMAC_SECRET`, `JWT_SECRET`, `JWT_EXPIRES` and `PORT` on the backend. Confirm the intended database per environment, consistent keys across replicas, and synchronized clocks. Revision logs use `VERCEL_GIT_COMMIT_SHA` and `RENDER_GIT_COMMIT` when present.
* Trace a real authorized request, its delivery result and protected session check after deployment. Compare email hashes and fixed-window bucket tags across the affected requests. If a 429 occurs without a corresponding backend block event, examine the upstream status, ID echo, routing and provider logs before attributing the response to the send quota.

The changes were verified locally. Production request logs, live environment values, actual SMTP acceptance and inbox delivery remain unverified.
