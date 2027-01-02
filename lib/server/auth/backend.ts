import { isAuthCode, type AuthCode } from "../../auth/messages";
import { BackendConfigError, getBackendConfig } from "./config";
import { authLog } from "./log";
import { isUuid } from "./validation";

export class BackendAuthError extends Error {
  constructor(
    public readonly status: number,
    public readonly code = "BACKEND_AUTH_ERROR",
    public readonly retryAfterSeconds?: number,
  ) {
    super("Backend authentication request failed (" + status + ")");
    this.name = "BackendAuthError";
  }
}

type Json = Record<string, unknown>;
function isObject(value: unknown): value is Json {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function retrySeconds(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 3600 ? value : undefined;
}

const connectionFailures = {
  ECONNREFUSED: { code: "BACKEND_CONNECTION_REFUSED", cause: "Connection refused." },
  ENOTFOUND: { code: "BACKEND_DNS_FAILURE", cause: "Backend hostname could not be resolved." },
  EAI_AGAIN: { code: "BACKEND_DNS_FAILURE", cause: "Backend hostname resolution timed out or is temporarily unavailable." },
  ETIMEDOUT: { code: "BACKEND_TIMEOUT", cause: "Network connection timed out." },
  UND_ERR_CONNECT_TIMEOUT: { code: "BACKEND_TIMEOUT", cause: "Backend connection timed out." },
  UND_ERR_HEADERS_TIMEOUT: { code: "BACKEND_TIMEOUT", cause: "Backend response headers timed out." },
  UND_ERR_BODY_TIMEOUT: { code: "BACKEND_TIMEOUT", cause: "Backend response body timed out." },
  REQUEST_TIMEOUT: { code: "BACKEND_TIMEOUT", cause: "Backend request exceeded its deadline." },
  ECONNRESET: { code: "BACKEND_NETWORK_ERROR", cause: "Connection reset by peer." },
  UND_ERR_SOCKET: { code: "BACKEND_NETWORK_ERROR", cause: "Backend socket closed or failed." },
  ERR_INVALID_URL: { code: "BACKEND_URL_INVALID", cause: "Backend request URL was rejected." },
} as const;

type NetworkCode = keyof typeof connectionFailures;

function getNetworkCode(error: unknown): NetworkCode | undefined {
  if (!(error instanceof Error)) return undefined;
  if (error.name === "TimeoutError") return "REQUEST_TIMEOUT";
  if ("code" in error && typeof error.code === "string" && Object.hasOwn(connectionFailures, error.code)) {
    return error.code as NetworkCode;
  }
  if (error instanceof AggregateError) {
    for (const reason of error.errors) {
      const code = getNetworkCode(reason);
      if (code) return code;
    }
  }
  return getNetworkCode(error.cause);
}

async function post(path: string, payload: object, requestId: string): Promise<Json> {
  const started = Date.now();
  let config: ReturnType<typeof getBackendConfig>;
  try {
    config = getBackendConfig();
  } catch (error) {
    if (!(error instanceof BackendConfigError)) throw error;
    authLog("auth.backend.request.failed", requestId, {
      path, stage: "backend_config", code: error.code, cause: error.message, durationMs: Date.now() - started,
    });
    throw new BackendAuthError(503, error.code);
  }
  const { backendUrl, authIssuerSecret } = config;
  const backendOrigin = new URL(backendUrl).origin;
  authLog("auth.backend.request.started", requestId, { stage: "backend_fetch", path, backendOrigin });

  let response: Response | undefined;
  let responseTimeMs: number | undefined;
  let responseBody: string;
  try {
    response = await fetch(backendUrl + path, {
      method: "POST", cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(10_000),
      headers: {
        Accept: "application/json", "Content-Type": "application/json",
        "X-Auth-Issuer-Secret": authIssuerSecret, "X-Request-ID": requestId,
      },
      body: JSON.stringify(payload),
    });
    responseTimeMs = Date.now() - started;
    responseBody = await response.text();
  } catch (error) {
    const networkCode = getNetworkCode(error);
    const failure = networkCode ? connectionFailures[networkCode] : {
      code: "BACKEND_NETWORK_ERROR", cause: "Backend request failed at the transport layer.",
    };
    authLog("auth.backend.request.failed", requestId, {
      path, backendOrigin, stage: response ? "backend_body" : "backend_fetch", status: response?.status,
      networkCode, ...failure, responseTimeMs, durationMs: Date.now() - started,
    });
    throw new BackendAuthError(503, failure.code);
  }

  let data: unknown;
  try { data = JSON.parse(responseBody); } catch { data = null; }
  const body = isObject(data) ? data : {};
  const echoed = response.headers.get("x-request-id");
  const diagnostics = {
    path, backendOrigin, stage: "backend_response", status: response.status, responseTimeMs, durationMs: Date.now() - started,
    requestIdEcho: !echoed ? "missing" : echoed === requestId ? "matched" : "mismatched",
    json: isObject(data),
  };
  if (!response.ok) {
    const known = isAuthCode(body.code) || body.code === "OTP_LIMIT_STATE_UNEXPECTED" || body.code === "AUTH_FORBIDDEN";
    const code = response.status >= 500 ? "BACKEND_HTTP_5XX"
      : known ? String(body.code) : response.status === 429 ? "AUTH_UPSTREAM_RATE_LIMITED" : "BACKEND_AUTH_ERROR";
    const retry = retrySeconds(body.retryAfterSeconds) ?? retrySeconds(Number(response.headers.get("retry-after")));
    authLog("auth.backend.request.failed", requestId, {
      ...diagnostics, code, upstreamCode: known ? body.code : undefined, retryAfterSeconds: retry,
    });
    throw new BackendAuthError(response.status, code, retry);
  }
  if (!isObject(data)) {
    authLog("auth.backend.request.failed", requestId, {
      ...diagnostics, code: "BACKEND_INVALID_RESPONSE", message: "Expected a JSON object.",
    });
    throw new BackendAuthError(502, "BACKEND_INVALID_RESPONSE");
  }
  authLog("auth.backend.request.completed", requestId, diagnostics);
  return data;
}

export type BackendChallenge = { challengeId: string; reservationId: string; window: string };
export async function createBackendChallenge(email: string, otp: string, requestId: string, challengeId?: string): Promise<BackendChallenge> {
  const data = await post("/auth/challenge", { email, otp, challengeId }, requestId);
  if (!isUuid(data.challengeId) || !isUuid(data.reservationId) ||
      typeof data.window !== "string" || !/^\d{1,12}$/.test(data.window) ||
      (challengeId && challengeId !== data.challengeId)) {
    authLog("auth.backend.contract.failed", requestId, {
      stage: "challenge", status: 502, code: "BACKEND_INVALID_RESPONSE",
      message: "Invalid challenge response.", hasReceipt: isUuid(data.reservationId),
    });
    throw new BackendAuthError(502, "BACKEND_INVALID_RESPONSE");
  }
  return { challengeId: data.challengeId, reservationId: data.reservationId, window: data.window };
}

// Only settlement is idempotent. Never retry challenge creation, SMTP, or verification.
async function settle(email: string, challenge: BackendChallenge, requestId: string, action: "complete" | "cancel") {
  const field = action === "complete" ? "confirmed" : "cancelled";
  for (let attempt = 1; ; attempt++) {
    try {
      const data = await post("/auth/challenge/" + action, { email, ...challenge }, requestId);
      if (data[field] !== true) throw new BackendAuthError(502, "BACKEND_INVALID_RESPONSE");
      return;
    } catch (error) {
      if (attempt >= 2 || !(error instanceof BackendAuthError) || error.status < 500) throw error;
      authLog("auth.otp.delivery.retry", requestId, { stage: action, code: error.code, status: error.status });
    }
  }
}

export function cancelBackendChallenge(email: string, challenge: BackendChallenge, requestId: string) {
  return settle(email, challenge, requestId, "cancel");
}

export function completeBackendChallenge(email: string, challenge: BackendChallenge, requestId: string) {
  return settle(email, challenge, requestId, "complete");
}

export async function issueBackendToken(email: string, challengeId: string, otp: string, requestId: string) {
  const data = await post("/auth/login", { email, challengeId, otp }, requestId);
  if (typeof data.token !== "string" || !data.token) throw new BackendAuthError(502, "BACKEND_INVALID_RESPONSE");
  return data.token;
}

export function publicAuthError(error: unknown): [number, AuthCode, unknown, number?] {
  if (error instanceof BackendAuthError) {
    const { status, code } = error;
    if (status === 429) {
      const reason = code === "OTP_SEND_LIMIT_EXCEEDED" || code === "OTP_RESEND_COOLDOWN"
        ? code : "AUTH_UPSTREAM_RATE_LIMITED";
      return [429, reason, error, error.retryAfterSeconds];
    }
    if (status === 409 && code === "OTP_RESEND_CONFLICT") return [409, code, error];
    if (status === 401) {
      const reason = code === "OTP_CHALLENGE_EXPIRED" || code === "OTP_ATTEMPTS_EXHAUSTED" ? code : "OTP_INVALID_OR_EXPIRED";
      return [401, reason, error];
    }
    if (status === 400) return [400, "AUTH_INVALID_REQUEST", error];
  }
  return [503, "AUTH_SERVICE_UNAVAILABLE", error];
}
