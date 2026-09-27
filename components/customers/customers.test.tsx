// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCustomers,
  getCustomerWishlist,
  type Customer,
} from "@/lib/api/customers";
import { CustomersList } from "./CustomersList";

vi.mock("@/lib/api/config", () => ({
  API_BASE_URL: "https://api.example.com",
}));
vi.mock("@/store/hooks", () => ({
  useAppSelector: () => "test-token",
}));
vi.mock("@/lib/api/customers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/customers")>()),
  getCustomers: vi.fn(),
  getCustomerWishlist: vi.fn(),
}));

const customers: Customer[] = [
  {
    _id: "507f1f77bcf86cd799439012",
    name: "Asha Sharma",
    phone: "+919876543210",
    createdAt: "2026-09-01T12:00:00.000Z",
    updatedAt: "2026-09-02T12:00:00.000Z",
    ordersCount: 4,
    wishlistCount: 2,
    wishlist: [],
  },
  {
    _id: "507f1f77bcf86cd799439013",
    name: "Ravi Kumar",
    phone: "+919876543211",
    createdAt: "2026-09-03T12:00:00.000Z",
    updatedAt: "2026-09-04T12:00:00.000Z",
    ordersCount: 1,
    wishlistCount: 0,
    wishlist: [],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value: function (this: HTMLDialogElement) {
      this.removeAttribute("open");
    },
  });
  vi.mocked(getCustomers).mockResolvedValue(customers);
  vi.mocked(getCustomerWishlist).mockResolvedValue({
    customer: {
      _id: customers[0]._id,
      name: customers[0].name,
      phone: customers[0].phone,
    },
    products: [],
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("customer list", () => {
  it("derives all summary values from the single customer list response", async () => {
    render(<CustomersList />);

    await screen.findByRole("table");

    const summary = screen.getByRole("region", { name: "Customer summary" });
    expect(within(summary).getByText("Total Customers").nextElementSibling?.textContent).toBe("2");
    expect(within(summary).getByText("Total Wishlist Items").nextElementSibling?.textContent).toBe("2");
    expect(within(summary).getByText("Customers With Wishlists").nextElementSibling?.textContent).toBe("1");
    expect(within(summary).getByText("Total Orders").nextElementSibling?.textContent).toBe("5");
    expect(getCustomers).toHaveBeenCalledTimes(1);
    expect(getCustomerWishlist).not.toHaveBeenCalled();
  });

  it("only loads wishlist details after the action is selected", async () => {
    render(<CustomersList />);
    await screen.findByRole("table");

    expect(getCustomerWishlist).not.toHaveBeenCalled();
    await userEvent.click(
      screen.getAllByRole("button", { name: "View Wishlist" })[0],
    );

    expect(await screen.findByRole("dialog")).toBeTruthy();
    await waitFor(() =>
      expect(getCustomerWishlist).toHaveBeenCalledWith(
        customers[0]._id,
        "test-token",
        expect.any(AbortSignal),
      ),
    );
    expect(screen.getByText("This wishlist is empty.")).toBeTruthy();
    expect(getCustomers).toHaveBeenCalledTimes(1);
  });

  it("shows the customer empty state", async () => {
    vi.mocked(getCustomers).mockResolvedValue([]);
    render(<CustomersList />);

    expect(await screen.findByText("No customers found.")).toBeTruthy();
    expect(screen.getByText("Registered customers will appear here.")).toBeTruthy();
  });
});
