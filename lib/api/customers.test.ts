import { afterEach, describe, expect, it, vi } from "vitest";
import { getCustomers, getCustomerWishlist } from "./customers";

vi.mock("./config", () => ({ API_BASE_URL: "https://api.example.com" }));

afterEach(() => vi.unstubAllGlobals());

describe("customer API integration", () => {
  it("loads the customer list with authentication and cancellation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await getCustomers("test-token", controller.signal);

    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe("/admin/customers");
    expect(options.headers.get("Authorization")).toBe("Bearer test-token");
    expect(options.signal).toBe(controller.signal);
  });

  it("encodes the customer id in the wishlist endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          customer: { _id: "customer/id", name: "Asha", phone: "+91" },
          products: [],
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await getCustomerWishlist("customer/id", "test-token");

    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe(
      "/admin/customers/customer%2Fid/wishlist",
    );
    expect(options.headers.get("Authorization")).toBe("Bearer test-token");
  });
});
