import type { Order } from "@/lib/api/orders";

const missing = "—";
const labelWidth = 19;
const divider = "─".repeat(56);

function clean(value: unknown): string {
  if (value === undefined || value === null || value === "") return missing;
  return String(value).replace(/\r\n?|\n/g, " ").trim() || missing;
}

function enumLabel(value?: string): string {
  return value ? value.split("_").map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join(" ") : missing;
}

function amount(value?: number): string {
  return value === undefined ? missing : new Intl.NumberFormat("en-IN", {
    style: "currency", currency: "INR", maximumFractionDigits: 2,
  }).format(value);
}

function date(value?: string): string {
  if (!value) return missing;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? missing : new Intl.DateTimeFormat("en-IN", {
    dateStyle: "long", timeStyle: "short", timeZone: "Asia/Kolkata",
  }).format(parsed);
}

function row(label: string, value: unknown): string {
  return `${label.padEnd(labelWidth)} ${clean(value)}`;
}

function section(title: string, lines: string[]): string[] {
  return [title.toUpperCase(), divider, ...lines];
}

function field(record: Record<string, unknown> | undefined, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record?.[key];
    if ((typeof value === "string" && value.trim()) || typeof value === "number") return clean(value);
  }
  return undefined;
}

function attribute(value: unknown): string {
  if (Array.isArray(value)) return value.map(attribute).join(", ");
  if (value && typeof value === "object") {
    return Object.entries(value).map(([key, part]) => `${enumLabel(key)}: ${attribute(part)}`).join(", ");
  }
  return clean(value);
}

export function formatOrderDetailsText(order: Order): string {
  const blocks: string[][] = [];
  blocks.push([
    `ORDER #${clean(order.orderNumber)}`,
    divider,
    row("Status", enumLabel(order.status)),
    row("Created", date(order.createdAt)),
  ]);

  blocks.push(section("Customer", [
    row("Name", order.customer?.customerName || "Guest customer"),
    row("Email", order.customer?.guestEmail),
    row("Phone", order.customer?.guestPhone),
  ]));

  const shipping = [order.shipping, order.shippingAddress, order.address].find((candidate) =>
    candidate && Object.values(candidate).some((value) =>
      typeof value === "number" || (typeof value === "string" && value.trim()),
    ),
  );
  const addressLines = [
    field(shipping, "addressLine1", "line1"), field(shipping, "addressLine2", "line2"),
    field(shipping, "landmark"),
    field(shipping, "city"), field(shipping, "state"),
    field(shipping, "postalCode", "pincode"), field(shipping, "country"),
  ].filter((line): line is string => Boolean(line));
  const recipient = field(shipping, "fullName", "recipient", "recipientName", "name");
  const phone = field(shipping, "phone");
  if (recipient || addressLines.length || phone) {
    blocks.push(section("Shipping address", [
      row("Recipient", recipient),
      ...addressLines.map((line, index) => row(index === 0 ? "Address" : "", line)),
      ...(phone ? [row("Phone", phone)] : []),
    ]));
  }

  if (order.items?.length) {
    const lines: string[] = [];
    order.items.forEach((item, index) => {
      if (index) lines.push("");
      lines.push(`${index + 1}. ${clean(item.variantSnapshot.name)}`);
      lines.push(row("SKU", item.variantSnapshot.sku));
      for (const [key, value] of Object.entries(item.variantSnapshot.attributes ?? {})) {
        lines.push(row(enumLabel(key), attribute(value)));
      }
      lines.push(row("Quantity", item.quantity));
      lines.push(row("Unit price", amount(item.variantSnapshot.price)));
      lines.push(row("Line subtotal", amount(item.subtotal)));
    });
    blocks.push(section("Items", lines));
  }

  const pricing = order.pricing;
  blocks.push(section("Pricing", [
    row("Subtotal", amount(pricing?.subtotal)),
    row("Discount", amount(pricing?.discount ?? pricing?.discountAmount)),
    row("Shipping", amount(pricing?.shippingFee ?? pricing?.shipping ?? pricing?.shippingAmount)),
    row("Tax", amount(pricing?.tax ?? pricing?.taxAmount)),
    divider,
    row("Grand total", amount(pricing?.grandTotal)),
  ]));

  if (order.appliedDiscount) {
    const discount = order.appliedDiscount;
    blocks.push(section("Applied discount", [
      row("Title", discount.title),
      row("ID", discount.discountId),
      row("Type / value", discount.discountType === "PERCENTAGE" ? `Percentage / ${discount.value}%` : `Amount / ${amount(discount.value)}`),
      row("Mode", enumLabel(discount.discountMode)),
    ]));
  }

  const payment = order.payment;
  blocks.push(section("Payment", [
    row("Method", enumLabel(payment?.method)),
    row("Status", enumLabel(payment?.status)),
    ...(payment?.onlineAmount !== undefined ? [row("Online amount", amount(payment.onlineAmount))] : []),
    ...(payment?.codAmount !== undefined ? [row("COD amount", amount(payment.codAmount))] : []),
    ...(payment?.merchantOrderId ? [row("Merchant order ID", payment.merchantOrderId)] : []),
    ...(payment?.transactionId ? [row("Transaction ID", payment.transactionId)] : []),
    ...(payment?.paidAt ? [row("Paid at", date(payment.paidAt))] : []),
  ]));

  if (order.timeline?.length) {
    blocks.push(section("Timeline", order.timeline.map((entry) => row(enumLabel(entry.status), date(entry.timestamp)))));
  }

  return `${blocks.map((lines) => lines.join("\n")).join("\n\n")}\n`;
}
