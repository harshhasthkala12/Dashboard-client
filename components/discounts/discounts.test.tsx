// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiscountForm } from "./DiscountForm";
import { DiscountsList } from "./DiscountsList";
import { createDiscount, deleteDiscount, getDiscounts, stopDiscount, updateDiscount, type Discount, type DiscountListResponse } from "@/lib/api/discounts";

vi.mock("@/lib/api/config", () => ({ API_BASE_URL: "https://api.example.com" }));
vi.mock("@/store/hooks", () => ({ useAppSelector: () => "test-token" }));
vi.mock("@/lib/api/discounts", async (importOriginal) => ({ ...await importOriginal<typeof import("@/lib/api/discounts")>(), createDiscount: vi.fn(), updateDiscount: vi.fn(), getDiscounts: vi.fn(), stopDiscount: vi.fn(), deleteDiscount: vi.fn() }));

const discount: Discount = { _id: "507f1f77bcf86cd799439011", discountId: "DISC-0001", title: "Diwali Offer", discountMode: "FLAT", discountType: "AMOUNT", value: 500, startAt: "2026-10-01T10:00:00Z", endAt: "2026-10-10T10:00:00Z", status: "ACTIVE", createdAt: "2026-09-08T10:00:00Z", updatedAt: "2026-09-08T10:00:00Z" };
const list = (entry = discount, page = 1): DiscountListResponse => ({ discounts: [entry], pagination: { page, limit: 20, total: 21, totalPages: 2 } });
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }

beforeEach(() => {
  vi.clearAllMocks();
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } });
  Object.defineProperty(HTMLDialogElement.prototype, "close", { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); } });
  vi.mocked(getDiscounts).mockImplementation(async (query) => list(discount, query.page));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("discount form interactions", () => {
  it("shows inline validation and never submits an invalid form", async () => {
    render(<DiscountForm token="test-token" onClose={vi.fn()} onSaved={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Create Discount" }));
    expect(screen.getByText("Enter a title.")).toBeTruthy();
    expect(screen.getByLabelText("Title *").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Value must be at least 1.")).toBeTruthy();
    expect(createDiscount).not.toHaveBeenCalled();
  });
  it("populates edit fields, disables while saving, and prevents duplicate submits", async () => {
    const request = deferred<Discount>();
    vi.mocked(updateDiscount).mockReturnValue(request.promise);
    const onSaved = vi.fn();
    render(<DiscountForm discount={discount} token="test-token" onClose={vi.fn()} onSaved={onSaved} />);
    expect((screen.getByLabelText("Title *") as HTMLInputElement).value).toBe("Diwali Offer");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect((screen.getByRole("button", { name: "Saving..." }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByLabelText("Title *").closest("fieldset")?.disabled).toBe(true);
    fireEvent.submit(screen.getByLabelText("Title *").closest("form")!);
    expect(updateDiscount).toHaveBeenCalledTimes(1);
    expect(updateDiscount).toHaveBeenCalledWith("DISC-0001", expect.objectContaining({ title: "Diwali Offer", startAt: discount.startAt.replace("Z", ".000Z") }), "test-token");
    await act(async () => request.resolve(discount));
    expect(onSaved).toHaveBeenCalledWith(discount);
  });
  it("retains form values and shows an error when saving fails", async () => {
    vi.mocked(updateDiscount).mockRejectedValue(new TypeError("Failed to fetch"));
    render(<DiscountForm discount={discount} token="test-token" onClose={vi.fn()} onSaved={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect((await screen.findByRole("alert")).textContent).toContain("connection");
    expect((screen.getByLabelText("Title *") as HTMLInputElement).value).toBe(discount.title);
    expect((screen.getByRole("button", { name: "Save Changes" }) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("discount list interactions", () => {
  it("creates a discount, closes the dialog, refreshes, and reports success", async () => {
    vi.mocked(createDiscount).mockResolvedValue(discount);
    render(<DiscountsList />);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "+ Create Discount" }));
    fireEvent.change(screen.getByLabelText("Title *"), { target: { value: "Diwali Offer" } });
    fireEvent.change(screen.getByLabelText("Value (₹) *"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Start date and time *"), { target: { value: "2026-10-01T10:00" } });
    fireEvent.change(screen.getByLabelText("End date and time *"), { target: { value: "2026-10-10T10:00" } });
    await userEvent.click(screen.getByRole("button", { name: /^Create Discount$/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(createDiscount).toHaveBeenCalledWith(expect.objectContaining({ title: "Diwali Offer", value: 500 }), "test-token");
    expect(screen.getByText("DISC-0001 created successfully.")).toBeTruthy();
    expect(getDiscounts).toHaveBeenCalledTimes(2);
  });
  it("keeps delete confirmation open and reports a failed deletion", async () => {
    vi.mocked(deleteDiscount).mockRejectedValue(new TypeError("Failed to fetch"));
    render(<DiscountsList />);
    const table = within(await screen.findByRole("table"));
    await userEvent.click(table.getByRole("button", { name: "Delete DISC-0001" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Discount" }));
    expect((await screen.findByRole("alert")).textContent).toContain("connection");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(table.getByText(discount.title)).toBeTruthy();
  });
  it("allows retry after the list request fails", async () => {
    vi.mocked(getDiscounts).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<DiscountsList />);
    expect((await screen.findByRole("alert")).textContent).toContain("connection");
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("table")).toBeTruthy();
  });
  it("shows loading, then table and mobile cards", async () => {
    const request = deferred<DiscountListResponse>();
    vi.mocked(getDiscounts).mockReturnValue(request.promise);
    const { container } = render(<DiscountsList />);
    expect(screen.getByText("Loading discounts...")).toBeTruthy();
    await act(async () => request.resolve(list()));
    expect(screen.getByRole("table")).toBeTruthy();
    expect(container.querySelector(".md\\:hidden")).toBeTruthy();
    expect(screen.queryByText("Loading discounts...")).toBeNull();
  });
  it("stops immediately after API success and shows a success notification", async () => {
    const stopped: Discount = { ...discount, status: "STOPPED" };
    vi.mocked(stopDiscount).mockResolvedValue(stopped);
    render(<DiscountsList />);
    const table = within(await screen.findByRole("table"));
    await waitFor(() => expect((table.getByRole("button", { name: "Stop DISC-0001" }) as HTMLButtonElement).disabled).toBe(false));
    vi.mocked(getDiscounts).mockResolvedValue(list(stopped));
    await userEvent.click(table.getByRole("button", { name: "Stop DISC-0001" }));
    expect(stopDiscount).toHaveBeenCalledWith("DISC-0001", "test-token");
    expect(await table.findByText("STOPPED")).toBeTruthy();
    expect(screen.getByText("DISC-0001 stopped successfully.")).toBeTruthy();
  });
  it("requires confirmation for deletion and supports cancel", async () => {
    vi.mocked(deleteDiscount).mockResolvedValue({ deleted: true });
    render(<DiscountsList />);
    const table = within(await screen.findByRole("table"));
    await userEvent.click(table.getByRole("button", { name: "Delete DISC-0001" }));
    expect(deleteDiscount).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(deleteDiscount).not.toHaveBeenCalled();
    await userEvent.click(table.getByRole("button", { name: "Delete DISC-0001" }));
    vi.mocked(getDiscounts).mockResolvedValue({ discounts: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    await userEvent.click(screen.getByRole("button", { name: "Delete Discount" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(deleteDiscount).toHaveBeenCalledTimes(1);
    expect(screen.getByText("DISC-0001 deleted successfully.")).toBeTruthy();
  });
  it("preserves search, status, and page after editing", async () => {
    vi.mocked(updateDiscount).mockResolvedValue(discount);
    render(<DiscountsList />);
    await screen.findByRole("table");
    await userEvent.type(screen.getByPlaceholderText("Search by title..."), "Diwali");
    await userEvent.selectOptions(screen.getByLabelText("Status"), "ACTIVE");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(vi.mocked(getDiscounts).mock.lastCall?.[0]).toMatchObject({ search: "Diwali", status: "ACTIVE" }));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(vi.mocked(getDiscounts).mock.lastCall?.[0].page).toBe(2));
    await userEvent.click(within(screen.getByRole("table")).getByRole("button", { name: "Edit DISC-0001" }));
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(vi.mocked(getDiscounts).mock.lastCall?.[0]).toMatchObject({ page: 2, search: "Diwali", status: "ACTIVE" });
    expect(screen.getByText("DISC-0001 updated successfully.")).toBeTruthy();
  });
  it("reports stop errors without changing the badge", async () => {
    vi.mocked(stopDiscount).mockRejectedValue(new TypeError("Failed to fetch"));
    render(<DiscountsList />);
    const table = within(await screen.findByRole("table"));
    await userEvent.click(table.getByRole("button", { name: "Stop DISC-0001" }));
    expect((await screen.findByRole("alert")).textContent).toContain("connection");
    expect(table.getByText("ACTIVE")).toBeTruthy();
  });
});
