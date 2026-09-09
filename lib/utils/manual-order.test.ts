import { describe, expect, it, vi, afterEach } from "vitest";
import { buildManualOrderPayload, calculateManualPricing, initialManualOrder, moneyInPaise } from "./manual-order";
import { createManualOrder } from "../api/orders";
import type { Product } from "../api/products";

vi.mock("../api/config", () => ({ API_BASE_URL: "https://api.example.com" }));

function validForm() {
  const form = initialManualOrder();
  form.customerName = " Jane ";
  form.phone = "9876543210";
  form.shipping = { fullName: "Jane", phone: form.phone, addressLine1: "1 Main Road", city: "Jaipur", state: "Rajasthan", postalCode: "302001", country: "India" };
  form.items = [{ key: 0, product: { _id: "507f1f77bcf86cd799439011", productId: "HHK-001", name: "Vase", slug: "vase", images: [{ url: "https://example.com/vase.jpg", position: 0 }], variants: [], pricing: 0.1 } as unknown as Product, variantSku: "", quantity: "3", unitPrice: "0.10" }];
  return form;
}

afterEach(() => vi.unstubAllGlobals());
describe("manual order checkout", () => {
  it("calculates in paise without floating point drift", () => {
    const form = validForm();
    expect(calculateManualPricing(form.items, "0.10", "0.20")).toEqual({ itemSubtotals: [0.3], pricing: { subtotal: 0.3, discount: 0.1, shippingFee: 0.2, grandTotal: 0.4, currency: "INR" } });
  });
  it.each(["", "-1", "1.001", "Infinity", "NaN", "9007199254740991"])("rejects invalid money %s", (value) => {
    expect(() => moneyInPaise(value)).toThrow();
  });
  it.each(["0", "-1", "1.5", "", "Infinity"])("rejects invalid quantity %s", (quantity) => {
    const form = validForm();
    form.items[0].quantity = quantity;
    expect(() => buildManualOrderPayload(form)).toThrow();
  });
  it("rejects discounts producing a negative total", () => {
    const form = validForm();
    form.discount = "1";
    expect(() => buildManualOrderPayload(form)).toThrow(/Discount/);
  });
  it("uses MongoDB product ID, copies shipping, and omits generated fields", () => {
    const payload = JSON.parse(JSON.stringify(buildManualOrderPayload(validForm())));
    expect(Object.keys(payload).sort()).toEqual(["billing", "customer", "items", "payment", "pricing", "shipping", "status"]);
    expect(payload.customer).toEqual({ customerName: "Jane", guestPhone: "9876543210" });
    expect(payload.billing).toEqual(payload.shipping);
    expect(payload.items[0]).toEqual({ productId: "507f1f77bcf86cd799439011", name: "Vase", slug: "vase", imageUrl: "https://example.com/vase.jpg", quantity: 3, unitPrice: 0.1, subtotal: 0.3 });
  });
  it("requires separate billing only when the toggle is unchecked", () => {
    const form = validForm();
    expect(() => buildManualOrderPayload(form)).not.toThrow();
    form.sameBilling = false;
    expect(() => buildManualOrderPayload(form)).toThrow(/billing/);
    form.billing = { ...form.shipping, fullName: "Someone else" };
    expect(buildManualOrderPayload(form).billing.fullName).toBe("Someone else");
  });
  it("requires selected products and active variants", () => {
    const form = validForm();
    form.items[0].product!.variants = [{ sku: "BLUE", name: "Blue", attributes: { color: "blue" }, isActive: true, imageUrl: "https://example.com/blue.jpg" }];
    expect(() => buildManualOrderPayload(form)).toThrow(/variant/);
    form.items[0].variantSku = "BLUE";
    expect(buildManualOrderPayload(form).items[0]).toMatchObject({ variantId: "BLUE", attributes: { color: "blue" }, imageUrl: "https://example.com/blue.jpg" });
    form.items[0].product!.variants[0].isActive = false;
    expect(() => buildManualOrderPayload(form)).toThrow(/variant/);
    form.items[0].product = null;
    expect(() => buildManualOrderPayload(form)).toThrow(/product/);
  });
  it("rejects blank required fields and invalid optional emails", () => {
    const form = validForm();
    form.customerName = "  ";
    expect(() => buildManualOrderPayload(form)).toThrow(/Customer/);
    form.customerName = "Jane";
    form.email = "invalid";
    expect(() => buildManualOrderPayload(form)).toThrow(/email/);
    form.email = "";
    form.shipping.email = "invalid";
    expect(() => buildManualOrderPayload(form)).toThrow(/email/);
  });
  it("posts the DTO to the authenticated manual orders endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ orderNumber: "HHK-20260908-0001" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const payload = buildManualOrderPayload(validForm());
    await expect(createManualOrder(payload, "test-token")).resolves.toEqual({ orderNumber: "HHK-20260908-0001" });
    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toMatch(/\/orders\/manual$/);
    expect(options.method).toBe("POST");
    expect(options.headers.get("Authorization")).toBe("Bearer test-token");
    expect(JSON.parse(options.body)).toEqual(JSON.parse(JSON.stringify(payload)));
  });
});
