import type { CreateManualOrderPayload, ManualOrderAddress, OrderStatus, PaymentMethod, PaymentStatus } from "../api/orders";
import type { Product } from "../api/products";
import { ApiError } from "../api/client";

export type ManualItem = { key: number; product: Product | null; variantSku: string; quantity: string; unitPrice: string };
export type ManualOrderForm = {
  customerName: string; phone: string; email: string;
  shipping: ManualOrderAddress; billing: ManualOrderAddress; sameBilling: boolean;
  items: ManualItem[]; discount: string; shippingFee: string;
  paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; transactionId: string; status: OrderStatus;
};
export const emptyAddress = (): ManualOrderAddress => ({ fullName: "", phone: "", email: "", addressLine1: "", addressLine2: "", city: "", state: "", postalCode: "", country: "India", landmark: "" });
export const emptyItem = (key: number): ManualItem => ({ key, product: null, variantSku: "", quantity: "1", unitPrice: "" });
export const initialManualOrder = (): ManualOrderForm => ({ customerName: "", phone: "", email: "", shipping: emptyAddress(), billing: emptyAddress(), sameBilling: true, items: [emptyItem(0)], discount: "0", shippingFee: "0", paymentMethod: "cod", paymentStatus: "pending", transactionId: "", status: "pending" });

// Perform all arithmetic in paise, matching the backend's consistency checks.
export function moneyInPaise(value: string) {
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new Error("Prices must be non-negative amounts with at most two decimal places.");
  const amount = Math.round(Number(value) * 100);
  if (!Number.isSafeInteger(amount)) throw new Error("Amount is too large.");
  return amount;
}
export function calculateManualPricing(items: ManualItem[], discount: string, shippingFee: string) {
  const itemSubtotals = items.map((item) => {
    const quantity = Number(item.quantity);
    if (!item.quantity.trim() || !Number.isSafeInteger(quantity) || quantity < 1) throw new Error("Each quantity must be a whole number of at least 1.");
    const subtotal = quantity * moneyInPaise(item.unitPrice);
    if (!Number.isSafeInteger(subtotal)) throw new Error("Item total is too large.");
    return subtotal;
  });
  const subtotal = itemSubtotals.reduce((sum, value) => sum + value, 0);
  const discountPaise = moneyInPaise(discount);
  const shippingPaise = moneyInPaise(shippingFee);
  const grandTotal = subtotal - discountPaise + shippingPaise;
  if (!Number.isSafeInteger(subtotal) || !Number.isSafeInteger(grandTotal)) throw new Error("Order total is too large.");
  if (grandTotal < 0) throw new Error("Discount cannot exceed subtotal plus shipping.");
  return { itemSubtotals: itemSubtotals.map((value) => value / 100), pricing: { subtotal: subtotal / 100, discount: discountPaise / 100, shippingFee: shippingPaise / 100, grandTotal: grandTotal / 100, currency: "INR" as const } };
}
function optionalEmail(value: string | undefined) {
  const email = value?.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Enter a valid email address.");
  return email || undefined;
}
function cleanAddress(address: ManualOrderAddress, label: string): ManualOrderAddress {
  for (const key of ["fullName", "phone", "addressLine1", "city", "state", "postalCode", "country"] as const) {
    if (!address[key].trim()) throw new Error(`Complete all required ${label} address fields.`);
  }
  return { fullName: address.fullName.trim(), phone: address.phone.trim(), email: optionalEmail(address.email), addressLine1: address.addressLine1.trim(), addressLine2: address.addressLine2?.trim() || undefined, city: address.city.trim(), state: address.state.trim(), postalCode: address.postalCode.trim(), country: address.country.trim(), landmark: address.landmark?.trim() || undefined };
}
export function buildManualOrderPayload(form: ManualOrderForm): CreateManualOrderPayload {
  if (!form.customerName.trim() || !form.phone.trim()) throw new Error("Customer name and phone are required.");
  if (!form.items.length) throw new Error("Add at least one item.");
  const { pricing, itemSubtotals } = calculateManualPricing(form.items, form.discount, form.shippingFee);
  const shipping = cleanAddress(form.shipping, "shipping");
  return {
    customer: { customerName: form.customerName.trim(), guestPhone: form.phone.trim(), guestEmail: optionalEmail(form.email) },
    shipping, billing: form.sameBilling ? { ...shipping } : cleanAddress(form.billing, "billing"),
    items: form.items.map((item, index) => {
      const product = item.product;
      if (!product || !/^[a-f\d]{24}$/i.test(product._id) || !product.name.trim()) throw new Error(`Select a product for item ${index + 1}.`);
      const variant = product.variants.find((entry) => entry.sku === item.variantSku && entry.isActive);
      if (product.variants.length && !variant) throw new Error(`Select an active variant for item ${index + 1}.`);
      return { productId: product._id, name: product.name, slug: product.slug, imageUrl: variant?.imageUrl || product.images[0]?.url, variantId: variant?.sku, attributes: variant?.attributes, quantity: Number(item.quantity), unitPrice: moneyInPaise(item.unitPrice) / 100, subtotal: itemSubtotals[index] };
    }),
    pricing, payment: { method: form.paymentMethod, status: form.paymentStatus, transactionId: form.transactionId.trim() || undefined }, status: form.status,
  };
}
export function manualOrderError(error: unknown) {
  if (error instanceof ApiError) {
    const data = error.data as { message?: string | string[]; error?: { message?: string } } | null;
    if (Array.isArray(data?.message)) return data.message.join(" ");
    if (typeof data?.message === "string") return data.message;
    if (typeof data?.error?.message === "string") return data.error.message;
    if (error.status === 401 || error.status === 403) return "Your session is no longer authorized. Please sign in again.";
    return "Unable to complete the request. Please try again.";
  }
  if (error instanceof TypeError) return "Unable to reach the server. Check your connection. If you submitted an order, check the orders list before retrying.";
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
