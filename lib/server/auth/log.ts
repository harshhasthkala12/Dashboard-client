import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { authMessages, type AuthCode } from "../../auth/messages";

const revision = process.env.VERCEL_GIT_COMMIT_SHA?.match(/^[a-f\d]{7,40}$/i)?.[0]?.slice(0, 12);

export function authEmailHash(email: string) {
  const key = process.env.AUTH_ISSUER_SECRET?.trim();
  if (!key) return undefined;
  return createHmac("sha256", key).update("auth-log:" + email.trim().toLowerCase()).digest("hex");
}

export function authLog(event: string, requestId: string, fields: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ event, requestId, service: "next", revision, timestamp: new Date().toISOString(), ...fields }));
}

// Never log the initial error text. It can contain a full SMTP reply or credentials.
export function errorFrames(error: unknown) {
  if (!(error instanceof Error)) return undefined;
  return error.stack?.split("\n")
    .filter(line => /^\s+at (?:[\w. <>[\]:/-]+\()?[\w.: /\\-]+:\d+:\d+\)?$/.test(line))
    .slice(0, 8).join("\n");
}

export function startAuthRequest(route: "send_otp" | "login") {
  const requestId = randomUUID();
  const started = Date.now();
  const headers = new Headers({ "X-Request-ID": requestId, "Cache-Control": "no-store" });
  let emailHash: string | undefined;
  function log(event: string, fields: Record<string, unknown> = {}) {
    authLog(event, requestId, { stage: route, emailHash, durationMs: Date.now() - started, ...fields });
  }
  log("auth.request.received");
  return {
    requestId, log,
    identify(email: string) { emailHash = authEmailHash(email); },
    success(body: object) {
      log("auth.request.completed", { status: 200 });
      return NextResponse.json(body, { headers });
    },
    fail(status: number, code: AuthCode, error?: unknown, retryAfterSeconds?: number) {
      const message = authMessages[code];
      if (retryAfterSeconds) headers.set("Retry-After", String(retryAfterSeconds));
      log("auth.request.failed", { status, code, message, stack: errorFrames(error), retryAfterSeconds });
      return NextResponse.json({ statusCode: status, code, message, retryAfterSeconds }, { status, headers });
    },
  };
}
