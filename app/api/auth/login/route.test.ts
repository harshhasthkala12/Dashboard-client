import { beforeEach, describe, expect, it, vi } from "vitest";

const issueBackendToken = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/server/auth/backend", () => ({ issueBackendToken }));
vi.mock("../../../../lib/server/auth/config", () => ({
  getAdminEmails: () => new Set(["admin@example.com"]),
}));

import { POST } from "./route";

describe("POST /api/auth/login", () => {
  beforeEach(() => { vi.clearAllMocks(); issueBackendToken.mockResolvedValue("jwt"); });

  it("requests and returns a NestJS token for an authorized email", async () => {
    const response = await POST(new Request("http://localhost/api/auth/login", {
      method: "POST", body: JSON.stringify({ email: " ADMIN@example.com " }),
    }));
    expect(issueBackendToken).toHaveBeenCalledWith("admin@example.com");
    expect(await response.json()).toEqual({ token: "jwt", admin: { email: "admin@example.com" } });
  });

  it("does not call NestJS for an unauthorized email", async () => {
    const response = await POST(new Request("http://localhost/api/auth/login", {
      method: "POST", body: JSON.stringify({ email: "other@example.com" }),
    }));
    expect(response.status).toBe(401);
    expect(issueBackendToken).not.toHaveBeenCalled();
  });
});
