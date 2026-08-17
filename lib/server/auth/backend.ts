import { getBackendConfig } from "./config";

export async function issueBackendToken(email: string): Promise<string> {
  const { backendUrl, authIssuerSecret } = getBackendConfig();
  const response = await fetch(`${backendUrl}/auth/login`, {
    method: "POST", cache: "no-store",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-Auth-Issuer-Secret": authIssuerSecret },
    body: JSON.stringify({ email }),
  });
  if (!response.ok) throw new Error(`Backend login failed with status ${response.status}`);
  const data = (await response.json()) as { token?: unknown };
  if (typeof data.token !== "string" || !data.token) throw new Error("Backend login returned an invalid response");
  return data.token;
}
