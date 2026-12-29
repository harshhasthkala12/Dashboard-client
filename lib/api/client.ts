import { API_BASE_URL } from "./config";
import { clearSessionForToken } from "@/lib/auth/session";

type ApiRequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown | FormData;
  token?: string;
  signal?: AbortSignal;
  base?: "backend" | "same-origin";
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly data: unknown,
  ) {
    super(`API request failed with status ${status}`);
    this.name = "ApiError";
  }
}

function createApiUrl(path: string, base: "backend" | "same-origin") {
  if (base === "same-origin") return path;
  const baseUrl = `${API_BASE_URL}/`;
  return new URL(path.replace(/^\/+/, ""), baseUrl).toString();
}

async function parseResponse(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

export async function apiRequest<T>(
  path: string,
  { method = "GET", body, token, signal, base = "backend" }: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });

  if (body !== undefined && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(createApiUrl(path, base), {
    method,
    headers,
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
    signal,
  });
  const data = await parseResponse(response);

  if (!response.ok) {
    if (response.status === 401 && token && base === "backend") {
      clearSessionForToken(token);
    }
    throw new ApiError(response.status, data);
  }

  return data as T;
}
