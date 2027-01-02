import { API_BASE_URL } from "./config";

export type ApiRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown | FormData;
  token?: string;
  signal?: AbortSignal;
  base?: "backend" | "same-origin";
  requestId?: string;
  onResponse?: (response: Response) => void;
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
  { method = "GET", body, token, signal, base = "backend", requestId, onResponse }: ApiRequestOptions = {},
): Promise<T> {
  const headers = new Headers({ Accept: "application/json" });

  if (body !== undefined && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (requestId) headers.set("X-Request-ID", requestId);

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
  onResponse?.(response);
  const data = await parseResponse(response);

  if (!response.ok) {
    throw new ApiError(response.status, data);
  }

  return data as T;
}
