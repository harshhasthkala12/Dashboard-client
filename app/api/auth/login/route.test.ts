import { beforeEach, describe, expect, it, vi } from "vitest";

const issueBackendToken = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/server/auth/backend", () => ({
  issueBackendToken,
  BackendAuthError: class BackendAuthError extends Error {
    constructor(public readonly status: number) { super(`Backend login failed with status ${status}`); }
  },
}));
vi.mock("../../../../lib/server/auth/config", () => ({
  getAdminEmails: () => new Set(["admin@example.com"]),
}));

import { POST } from "./route";
import { BackendAuthError } from "../../../../lib/server/auth/backend";

describe("POST /api/auth/login", () => {
  beforeEach(() => { vi.clearAllMocks(); issueBackendToken.mockResolvedValue("jwt"); });

  it("requests and returns a NestJS token for an authorized email", async () => {
    const response = await POST(new Request("http://localhost/api/auth/login", {
      method: "POST", body: JSON.stringify({ email: " ADMIN@example.com ", challengeId: "123e4567-e89b-42d3-a456-426614174000", otp: "483921" }),
    }));
    expect(issueBackendToken).toHaveBeenCalledWith("admin@example.com", "123e4567-e89b-42d3-a456-426614174000", "483921");
    expect(await response.json()).toEqual({ token: "jwt", admin: { email: "admin@example.com" } });
  });

  it("does not call NestJS for an unauthorized email", async () => {
    const response = await POST(new Request("http://localhost/api/auth/login", {
      method: "POST", body: JSON.stringify({ email: "other@example.com", challengeId: "123e4567-e89b-42d3-a456-426614174000", otp: "483921" }),
    }));
    expect(response.status).toBe(401);
    expect(issueBackendToken).not.toHaveBeenCalled();
  });

  it("returns a rate-limit response when the backend rejects token issuance with 429", async () => {
    issueBackendToken.mockRejectedValue(new BackendAuthError(429));
    const response = await POST(new Request("http://localhost/api/auth/login", {
      method: "POST", body: JSON.stringify({ email: "admin@example.com", challengeId: "123e4567-e89b-42d3-a456-426614174000", otp: "483921" }),
    }));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ message: "Sign-in is temporarily rate limited. Please wait and try again." });
  });

  it("rejects the old email-only login contract", async () => {
    const response = await POST(new Request("http://localhost/api/auth/login", {
      method: "POST", body: JSON.stringify({ email: "admin@example.com" }),
    }));
    expect(response.status).toBe(401);
    expect(issueBackendToken).not.toHaveBeenCalled();
  });
});
