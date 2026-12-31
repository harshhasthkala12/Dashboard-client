import { getBackendConfig } from "./config";
import { isUuid } from "./validation";

export class BackendAuthError extends Error {
  constructor(public readonly status: number) {
    super(`Backend authentication request failed (${status})`);
    this.name = "BackendAuthError";
  }
}

async function post(path: string, payload: object): Promise<unknown> {
  const { backendUrl, authIssuerSecret } = getBackendConfig();
  const response = await fetch(`${backendUrl}${path}`, {
    method: "POST", cache: "no-store",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-Auth-Issuer-Secret": authIssuerSecret },
    body: JSON.stringify(payload),
  });
  if (!response.ok) throw new BackendAuthError(response.status);
  try { return await response.json() as unknown; }
  catch { throw new BackendAuthError(502); }
}

export async function createBackendChallenge(email: string, otp: string, challengeId?: string): Promise<string> {
  const data = await post("/auth/challenge", challengeId ? { email, otp, challengeId } : { email, otp });
  if (!data || typeof data !== "object" || !("challengeId" in data) || !isUuid(data.challengeId)) throw new BackendAuthError(502);
  return data.challengeId;
}

export async function cancelBackendChallenge(challengeId: string): Promise<void> {
  const data = await post("/auth/challenge/cancel", { challengeId });
  if (!data || typeof data !== "object" || !("cancelled" in data) || data.cancelled !== true) throw new BackendAuthError(502);
}

export async function issueBackendToken(email: string, challengeId: string, otp: string): Promise<string> {
  const data = await post("/auth/login", { email, challengeId, otp });
  if (!data || typeof data !== "object" || !("token" in data) || typeof data.token !== "string" || !data.token) throw new BackendAuthError(502);
  return data.token;
}
