import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./client";
import { createDiscount, deleteDiscount, discountError, getDiscounts, stopDiscount, updateDiscount, type DiscountPayload } from "./discounts";

vi.mock("./config", () => ({ API_BASE_URL: "https://api.example.com" }));
afterEach(() => vi.unstubAllGlobals());
const payload: DiscountPayload = { title: "Diwali", discountMode: "FLAT", discountType: "AMOUNT", value: 500, startAt: "2026-10-01T00:00:00Z", endAt: "2026-10-10T00:00:00Z" };

describe("discount API integration", () => {
  it("preserves list query parameters and sends auth and cancellation signal", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ discounts: [], pagination: { page: 3, limit: 20, total: 0, totalPages: 0 } })));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    await getDiscounts({ page: 3, limit: 20, search: "Diwali & gifts", status: "ACTIVE", sortBy: "startAt", sortOrder: "asc" }, "token", controller.signal);
    const [url, options] = fetchMock.mock.calls[0];
    expect(Object.fromEntries(new URL(url).searchParams)).toEqual({ page: "3", limit: "20", search: "Diwali & gifts", status: "ACTIVE", sortBy: "startAt", sortOrder: "asc" });
    expect(options.headers.get("Authorization")).toBe("Bearer token");
    expect(options.signal).toBe(controller.signal);
  });
  it.each([
    ["create", "POST", "/discounts"], ["update", "PATCH", "/discounts/DISC-0001"], ["stop", "PATCH", "/discounts/DISC-0001/stop"], ["delete", "DELETE", "/discounts/DISC-0001"],
  ])("calls the %s endpoint with the correct contract", async (action, method, path) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ discountId: "DISC-0001" })));
    vi.stubGlobal("fetch", fetchMock);
    if (action === "create") await createDiscount(payload, "token");
    else if (action === "update") await updateDiscount("DISC-0001", payload, "token");
    else if (action === "stop") await stopDiscount("DISC-0001", "token");
    else await deleteDiscount("DISC-0001", "token");
    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe(path);
    expect(options.method).toBe(method);
    expect(options.headers.get("Authorization")).toBe("Bearer token");
    expect(options.body).toBe(action === "create" || action === "update" ? JSON.stringify(payload) : undefined);
  });
  it("surfaces backend validation and network errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: ["Invalid value", "Invalid period"] }), { status: 400 })));
    await expect(createDiscount(payload, "token")).rejects.toBeInstanceOf(ApiError);
    expect(discountError(new ApiError(400, { message: ["Invalid value", "Invalid period"] }))).toBe("Invalid value Invalid period");
    expect(discountError(new TypeError("Failed to fetch"))).toContain("connection");
  });
});
