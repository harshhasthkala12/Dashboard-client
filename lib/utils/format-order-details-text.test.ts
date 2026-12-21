import { describe, expect, it } from "vitest";
import type { Order } from "@/lib/api/orders";
import { formatOrderDetailsText } from "./format-order-details-text";

const complete: Order = {
  orderNumber: "ORD-42", status: "confirmed", createdAt: "2026-11-30T10:00:00Z",
  customer: { customerName: "Asha Rao", guestEmail: "asha@example.com", guestPhone: "9999999999" },
  shipping: { fullName: "Asha Rao", addressLine1: "12 Lake Road", addressLine2: "Flat 3", city: "Pune", state: "Maharashtra", postalCode: "411001", country: "India", phone: "9999999999" },
  items: [{ variantSnapshot: { name: "Blue shirt", sku: "SHIRT-BL", price: 799, attributes: { size: "M", color: "Blue" } }, quantity: 2, subtotal: 1598 }],
  pricing: { subtotal: 1598, discountAmount: 100, shippingAmount: 40, taxAmount: 20, grandTotal: 1558 },
  appliedDiscount: { title: "Welcome", discountId: "DISC-1", discountType: "AMOUNT", value: 100, discountMode: "FLAT" },
  payment: { method: "partial_cod", status: "paid", onlineAmount: 1000, codAmount: 558, merchantOrderId: "MO-1", transactionId: "TX-1", paidAt: "2026-11-30T11:00:00Z" },
  timeline: [{ status: "pending", timestamp: "2026-11-30T10:00:00Z" }, { status: "confirmed", timestamp: "2026-11-30T11:00:00Z" }],
};

describe("formatOrderDetailsText", () => {
  it("prints every available section with aligned labels and LF endings", () => {
    const text = formatOrderDetailsText(complete);
    for (const section of ["ORDER #ORD-42", "CUSTOMER", "SHIPPING ADDRESS", "ITEMS", "PRICING", "APPLIED DISCOUNT", "PAYMENT", "TIMELINE"]) expect(text).toContain(section);
    for (const detail of ["Asha Rao", "asha@example.com", "12 Lake Road", "Flat 3", "1. Blue shirt", "SHIRT-BL", "Size", "Blue", "Quantity", "Unit price", "Line subtotal", "Grand total", "Welcome", "DISC-1", "Amount /", "Flat", "Partial Cod", "MO-1", "TX-1", "Paid at", "Pending"]) expect(text).toContain(detail);
    const subtotalRow = text.split("\n").find((line) => line.startsWith("Subtotal"))!;
    const totalRow = text.split("\n").find((line) => line.startsWith("Grand total"))!;
    expect(subtotalRow.indexOf("₹")).toBe(totalRow.indexOf("₹"));
    expect(subtotalRow).toContain("₹1,598");
    expect(totalRow).toContain("₹1,558");
    expect(text).not.toContain("\r");
    expect(text).not.toContain("{");
    expect(text.endsWith("\n")).toBe(true);
  });

  it("uses fallbacks and omits empty optional sections", () => {
    const text = formatOrderDetailsText({ orderNumber: "MIN-1" });
    expect(text).toContain("Status              —");
    expect(text).toContain("Name                Guest customer");
    expect(text).toContain("Grand total         —");
    expect(text).not.toContain("SHIPPING ADDRESS");
    expect(text).not.toContain("ITEMS");
    expect(text).not.toContain("APPLIED DISCOUNT");
    expect(text).not.toContain("TIMELINE");
  });

  it("uses another address shape when the first one is empty", () => {
    const text = formatOrderDetailsText({ orderNumber: "A-1", shipping: {}, shippingAddress: { recipientName: "Mira", line1: "9 Market Road", landmark: "Near library", pincode: "411002" } });
    expect(text).toContain("Mira");
    expect(text).toContain("9 Market Road");
    expect(text).toContain("Near library");
    expect(text).toContain("411002");
  });
});
