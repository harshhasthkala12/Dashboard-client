import { beforeEach, describe, expect, it, vi } from "vitest";
const issueBackendToken = vi.hoisted(() => vi.fn());
vi.mock("../../../../lib/server/auth/backend", async (original) => ({
  ...await original<typeof import("../../../../lib/server/auth/backend")>(), issueBackendToken,
}));
vi.mock("../../../../lib/server/auth/config", () => ({ getAdminEmails: () => new Set(["admin@example.com"]) }));
import { POST } from "./route";
import { BackendAuthError } from "../../../../lib/server/auth/backend";
const id = "123e4567-e89b-42d3-a456-426614174000";
const request = (body: object) => new Request("http://localhost/api/auth/login", { method: "POST", body: JSON.stringify(body) });
describe("login", () => {
  beforeEach(() => { vi.clearAllMocks(); issueBackendToken.mockResolvedValue("jwt"); });
  it("issues JWT only after backend verification", async () => {
    const response = await POST(request({ email: " ADMIN@example.com ", challengeId: id, otp: "000123" }));
    expect(issueBackendToken).toHaveBeenCalledWith("admin@example.com", id, "000123", expect.any(String));
    expect(await response.json()).toEqual({ token: "jwt", admin: { email: "admin@example.com" } });
  });
  it.each([{ email: "admin@example.com" }, { email: "admin@example.com", challengeId: "bad", otp: "123456" }, { email: "admin@example.com", challengeId: id }, { email: "admin@example.com", challengeId: id, otp: "12345" }])("rejects incomplete login", async body => {
    expect((await POST(request(body))).status).toBe(400); expect(issueBackendToken).not.toHaveBeenCalled();
  });
  it("rejects unauthorized email", async () => {
    expect((await POST(request({ email: "other@example.com", challengeId: id, otp: "123456" }))).status).toBe(401);
    expect(issueBackendToken).not.toHaveBeenCalled();
  });
  it.each([401, 429, 503])("preserves relevant upstream failure %i", async status => {
    issueBackendToken.mockRejectedValue(new BackendAuthError(status));
    const response = await POST(request({ email: "admin@example.com", challengeId: id, otp: "123456" }));
    expect(response.status).toBe(status);
    expect((await response.json()).token).toBeUndefined();
  });
});
