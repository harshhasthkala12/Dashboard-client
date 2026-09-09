import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./client";
import {
  deleteOrder,
  deleteOrdersByCustomer,
  orderError,
  updateOrderStatus,
} from "./orders";

vi.mock("./config", () => ({ API_BASE_URL: "https://api.example.com" }));

afterEach(() => vi.unstubAllGlobals());

describe("order status and delete API integration", () => {
  it.each([
    {
      action: "status update",
      method: "PATCH",
      path: "/orders/HHK-20260816-0001/status",
      body: { status: "confirmed", paymentStatus: "paid" },
    },
    {
      action: "single delete",
      method: "DELETE",
      path: "/orders/HHK-20260816-0001",
      body: undefined,
    },
    {
      action: "customer delete",
      method: "DELETE",
      path: "/orders/by-customer",
      body: { customerName: "John Doe" },
    },
  ])("sends the $action request contract", async ({ action, method, path, body }) => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify(
          action === "customer delete"
            ? { deletedCount: 5 }
            : action === "single delete"
              ? { deleted: true, orderNumber: "HHK-20260816-0001" }
              : { orderNumber: "HHK-20260816-0001" },
        ),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    if (action === "status update") {
      await updateOrderStatus(
        "HHK-20260816-0001",
        { status: "confirmed", paymentStatus: "paid" },
        "token",
      );
    } else if (action === "single delete") {
      await deleteOrder("HHK-20260816-0001", "token");
    } else {
      await deleteOrdersByCustomer("John Doe", "token");
    }

    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe(path);
    expect(options.method).toBe(method);
    expect(options.headers.get("Authorization")).toBe("Bearer token");
    expect(options.body).toBe(body === undefined ? undefined : JSON.stringify(body));
  });

  it("surfaces backend and network errors", () => {
    expect(orderError(new ApiError(400, { message: ["Validation failed"] }))).toBe(
      "Validation failed",
    );
    expect(orderError(new ApiError(404, null))).toBe("Order not found.");
    expect(orderError(new TypeError("Failed to fetch"))).toContain("connection");
  });
});
