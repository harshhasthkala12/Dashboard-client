"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { ApiError } from "@/lib/api/client";
import {
  getOrder,
  updateOrderStatus,
  type Order,
  type OrderItem,
  type UpdateOrderStatusPayload,
} from "@/lib/api/orders";
import { useAppSelector } from "@/store/hooks";
import {
  formatEnumLabel,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "./OrderBadges";
import { OrderStatusEditor } from "./OrderStatusEditor";

function formatAmount(value?: number) {
  return value === undefined
    ? "—"
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

function formatDate(value?: string) {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "long",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
}

function stringValue(record: Record<string, unknown> | undefined, key: string) {
  const value = record?.[key];
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
}

function itemImage(item: OrderItem) {
  if (typeof item.image === "string") return item.image;
  return item.image?.url ?? item.imageUrl;
}

export function OrderDetail({ orderNumber }: { orderNumber: string }) {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getOrder(orderNumber, token, controller.signal)
      .then(setOrder)
      .catch((requestError: unknown) => {
        if (
          requestError instanceof DOMException &&
          requestError.name === "AbortError"
        ) return;
        setError(
          requestError instanceof ApiError && requestError.status === 404
            ? "Order not found."
            : "Something went wrong. Please try again.",
        );
      });
    return () => controller.abort();
  }, [orderNumber, token]);

  if (error) {
    return (
      <Card className="text-center">
        <p className="text-sm font-medium text-danger">{error}</p>
        <Link
          href="/orders"
          className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
        >
          Back to Orders
        </Link>
      </Card>
    );
  }

  if (!order) {
    return (
      <Card className="text-center text-sm text-muted">Loading order...</Card>
    );
  }

  async function saveStatus(payload: UpdateOrderStatusPayload) {
    if (!token) return;
    await updateOrderStatus(orderNumber, payload, token);
    setOrder((current) =>
      current
        ? {
            ...current,
            status: payload.status ?? current.status,
            payment: payload.paymentStatus
              ? { ...current.payment, status: payload.paymentStatus }
              : current.payment,
          }
        : current,
    );
    setNotice("Order status updated successfully.");
  }

  const address = order.shipping ?? order.shippingAddress ?? order.address;
  const recipient =
    stringValue(address, "fullName") ??
    stringValue(address, "recipient") ??
    stringValue(address, "recipientName") ??
    stringValue(address, "name");
  const addressLines = [
    stringValue(address, "addressLine1") ?? stringValue(address, "line1"),
    stringValue(address, "addressLine2") ?? stringValue(address, "line2"),
    stringValue(address, "city"),
    stringValue(address, "state"),
    stringValue(address, "postalCode") ?? stringValue(address, "pincode"),
    stringValue(address, "country"),
  ].filter(Boolean);
  const hasShipping = recipient || addressLines.length || stringValue(address, "phone");
  const pricingRows = [
    ["Subtotal", order.pricing?.subtotal],
    ["Discount", order.pricing?.discount ?? order.pricing?.discountAmount],
    ["Shipping", order.pricing?.shippingFee ?? order.pricing?.shipping ?? order.pricing?.shippingAmount],
    ["Tax", order.pricing?.tax ?? order.pricing?.taxAmount],
    ["Grand Total", order.pricing?.grandTotal],
  ] as const;

  return (
    <div className="space-y-5">
      <Link href="/orders" className="inline-block text-sm font-medium text-primary hover:underline">
        ← Back to Orders
      </Link>
      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-success"
        >
          <p>{notice}</p>
          <button
            type="button"
            className="font-medium underline"
            onClick={() => setNotice(null)}
          >
            Dismiss
          </button>
        </div>
      )}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div><p className="text-sm text-muted">Order</p><h1 className="mt-1 text-2xl font-semibold">#{order.orderNumber}</h1><p className="mt-2 text-sm text-muted">Created {formatDate(order.createdAt)}</p></div>
          <OrderStatusBadge status={order.status} />
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Manage Status</h2>
        <p className="mt-1 text-sm text-muted">
          Update the fulfilment or payment state for this order.
        </p>
        <div className="mt-5">
          <OrderStatusEditor
            status={order.status}
            paymentStatus={order.payment?.status}
            onSave={saveStatus}
          />
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card><h2 className="text-lg font-semibold">Customer</h2><dl className="mt-4 space-y-3 text-sm"><div><dt className="text-muted">Name</dt><dd className="font-medium">{order.customer?.customerName || "Guest customer"}</dd></div><div><dt className="text-muted">Email</dt><dd>{order.customer?.guestEmail || "—"}</dd></div><div><dt className="text-muted">Phone</dt><dd>{order.customer?.guestPhone || "—"}</dd></div></dl></Card>
        <Card><h2 className="text-lg font-semibold">Payment</h2><dl className="mt-4 space-y-3 text-sm"><div><dt className="text-muted">Method</dt><dd className="font-medium">{formatEnumLabel(order.payment?.method)}</dd></div><div><dt className="mb-1.5 text-muted">Status</dt><dd><PaymentStatusBadge status={order.payment?.status} /></dd></div></dl></Card>
      </div>

      {order.items && order.items.length > 0 && (
        <Card><h2 className="text-lg font-semibold">Items</h2><div className="mt-4 divide-y divide-border">{order.items.map((item, index) => <div key={`${item.sku ?? item.productName ?? item.name ?? "item"}-${index}`} className="flex gap-4 py-4 first:pt-0 last:pb-0">{itemImage(item) ? <Image unoptimized src={itemImage(item)!} alt={item.productName ?? item.name ?? "Order item"} width={64} height={64} className="size-16 rounded-md border border-border object-cover" /> : <div className="flex size-16 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">No image</div>}<div className="min-w-0 flex-1"><p className="font-medium">{item.productName ?? item.name ?? "Order item"}</p>{(item.variantName ?? item.variant) && <p className="text-sm text-muted">{item.variantName ?? item.variant}</p>}{item.sku && <p className="text-xs text-muted">SKU: {item.sku}</p>}<div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"><span>Quantity: {item.quantity ?? "—"}</span><span>Unit price: {formatAmount(item.unitPrice ?? item.price)}</span><span>Subtotal: {formatAmount(item.subtotal)}</span></div></div></div>)}</div></Card>
      )}

      {hasShipping && <Card><h2 className="text-lg font-semibold">Shipping</h2><div className="mt-4 text-sm">{recipient && <p className="font-medium">{recipient}</p>}{addressLines.map((line) => <p key={line}>{line}</p>)}{stringValue(address, "phone") && <p className="mt-2 text-muted">Phone: {stringValue(address, "phone")}</p>}</div></Card>}

      <Card><h2 className="text-lg font-semibold">Pricing</h2><dl className="mt-4 space-y-3 text-sm">{pricingRows.filter(([, value]) => value !== undefined).map(([label, value]) => <div key={label} className={`flex justify-between gap-4 ${label === "Grand Total" ? "border-t border-border pt-3 text-base font-semibold" : ""}`}><dt className={label === "Grand Total" ? "" : "text-muted"}>{label}</dt><dd>{formatAmount(value)}</dd></div>)}</dl></Card>
    </div>
  );
}
