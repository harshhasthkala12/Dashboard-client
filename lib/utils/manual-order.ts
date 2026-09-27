import type { AppliedDiscount, CreateManualOrderPayload, ManualOrderAddress, OrderStatus, PaymentMethod, PaymentStatus } from "../api/orders";
import type { Product } from "../api/products";
import { ApiError } from "../api/client";

export type ManualItem = { key: number; product: Product | null; variantSku: string; quantity: string; unitPrice: string };
export type ManualOrderForm = {
  customerName: string; phone: string; email: string;
  shipping: ManualOrderAddress; billing: ManualOrderAddress; sameBilling: boolean;
  items: ManualItem[]; discount: string; shippingFee: string;
  appliedDiscount: { enabled: boolean; discountId: string; title: string; discountMode: AppliedDiscount["discountMode"]; discountType: AppliedDiscount["discountType"]; value: string };
  paymentMethod: PaymentMethod; paymentStatus: PaymentStatus; onlineAmount: string; codAmount: string; merchantOrderId: string; paidAt: string; transactionId: string; status: OrderStatus;
};
export const emptyAddress = (): ManualOrderAddress => ({ fullName: "", phone: "", email: "", addressLine1: "", addressLine2: "", city: "", state: "", postalCode: "", country: "India", landmark: "" });
export const emptyItem = (key: number): ManualItem => ({ key, product: null, variantSku: "", quantity: "1", unitPrice: "" });
export const initialManualOrder = (): ManualOrderForm => ({ customerName: "", phone: "", email: "", shipping: emptyAddress(), billing: emptyAddress(), sameBilling: true, items: [emptyItem(0)], discount: "0", shippingFee: "0", appliedDiscount: { enabled: false, discountId: "", title: "", discountMode: "FLAT", discountType: "AMOUNT", value: "" }, paymentMethod: "cod", paymentStatus: "pending", onlineAmount: "", codAmount: "", merchantOrderId: "", paidAt: "", transactionId: "", status: "pending" });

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
  let appliedDiscount: AppliedDiscount | undefined;
  if (form.appliedDiscount.enabled) {
    const discountId = form.appliedDiscount.discountId.trim();
    const title = form.appliedDiscount.title.trim();
    if (!discountId || !title) throw new Error("Complete the applied discount ID and title.");
    const value = moneyInPaise(form.appliedDiscount.value) / 100;
    if (value < 1) throw new Error("Applied discount value must be at least 1.");
    if (form.appliedDiscount.discountType === "PERCENTAGE" && value > 100) throw new Error("Percentage value must be between 1 and 100.");
    const expectedDiscountPaise = form.appliedDiscount.discountType === "PERCENTAGE"
      ? Math.round((Math.round(pricing.subtotal * 100) * value) / 100)
      : Math.round(value * 100);
    if (Math.round(pricing.discount * 100) !== expectedDiscountPaise) throw new Error("Discount amount must match the applied discount details.");
    appliedDiscount = { discountId, title, discountMode: form.appliedDiscount.discountMode, discountType: form.appliedDiscount.discountType, value };
  }
  const grandTotalPaise = Math.round(pricing.grandTotal * 100);
  let onlineAmountPaise: number;
  let codAmountPaise: number;
  if (form.paymentMethod === "cod") {
    onlineAmountPaise = 0;
    codAmountPaise = grandTotalPaise;
  } else if (form.paymentMethod === "partial_cod") {
    onlineAmountPaise = moneyInPaise(form.onlineAmount);
    codAmountPaise = moneyInPaise(form.codAmount);
    if (onlineAmountPaise <= 0 || codAmountPaise <= 0 || onlineAmountPaise + codAmountPaise !== grandTotalPaise) throw new Error("Partial COD amounts must be positive and add up to the grand total.");
  } else {
    onlineAmountPaise = grandTotalPaise;
    codAmountPaise = 0;
  }
  const paidAtInput = form.paidAt.trim();
  if (paidAtInput && form.paymentStatus !== "paid" && form.paymentStatus !== "refunded") throw new Error("Paid at is only valid for paid or refunded payments.");
  const paidAtDate = paidAtInput ? new Date(paidAtInput) : undefined;
  if (paidAtDate && Number.isNaN(paidAtDate.getTime())) throw new Error("Enter a valid paid at date and time.");
  return {
    customer: { customerName: form.customerName.trim(), guestPhone: form.phone.trim(), guestEmail: optionalEmail(form.email) },
    shipping, billing: form.sameBilling ? { ...shipping } : cleanAddress(form.billing, "billing"),
    items: form.items.map((item, index) => {
      const product = item.product;
      if (!product || !product.productId.trim() || !product.name.trim()) throw new Error(`Select a product for item ${index + 1}.`);
      const variant = product.variants.find((entry) => entry.sku === item.variantSku && entry.isActive);
      if (product.variants.length && !variant) throw new Error(`Select an active variant for item ${index + 1}.`);
      return { variantSnapshot: { sku: variant?.sku ?? product.productId, name: variant?.name ?? product.name, price: moneyInPaise(item.unitPrice) / 100, attributes: variant?.attributes ?? {}, ...(variant?.imageUrl || product.images[0]?.url ? { imageUrl: variant?.imageUrl || product.images[0]?.url } : {}) }, quantity: Number(item.quantity), subtotal: itemSubtotals[index] };
    }),
    pricing,
    ...(appliedDiscount ? { appliedDiscount } : {}),
    payment: { method: form.paymentMethod, status: form.paymentStatus, onlineAmount: onlineAmountPaise / 100, codAmount: codAmountPaise / 100, ...(form.merchantOrderId.trim() ? { merchantOrderId: form.merchantOrderId.trim() } : {}), ...(paidAtDate ? { paidAt: paidAtDate.toISOString() } : {}), ...(form.transactionId.trim() ? { transactionId: form.transactionId.trim() } : {}) },
    status: form.status,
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
