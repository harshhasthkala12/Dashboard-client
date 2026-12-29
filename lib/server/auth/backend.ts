import { getBackendConfig } from "./config";

export class BackendAuthError extends Error {
  constructor(public readonly status: number) {
    super(`Backend login failed with status ${status}`);
  }
}

async function backendRequest(path: string, body: object) {
  const { backendUrl, authIssuerSecret } = getBackendConfig();
  const response = await fetch(`${backendUrl}${path}`, {
    method: "POST", cache: "no-store",
    signal: AbortSignal.timeout(10_000),
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-Auth-Issuer-Secret": authIssuerSecret },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new BackendAuthError(response.status);
  return response.json() as Promise<Record<string, unknown>>;
}

export async function createBackendChallenge(email: string, otp: string, challengeId?: string): Promise<string> {
  const data = await backendRequest("/auth/challenge", { email, otp, challengeId });
  if (typeof data.challengeId !== "string" || !data.challengeId) throw new Error("Backend challenge returned an invalid response");
  return data.challengeId;
}

export async function cancelBackendChallenge(challengeId: string): Promise<void> {
  await backendRequest("/auth/challenge/cancel", { challengeId });
}

export async function issueBackendToken(email: string, challengeId: string, otp: string): Promise<string> {
  const data = await backendRequest("/auth/login", { email, challengeId, otp });
  if (typeof data.token !== "string" || !data.token) throw new Error("Backend login returned an invalid response");
  return data.token;
}
