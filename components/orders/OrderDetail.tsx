"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api/client";
import { formatOrderDetailsText } from "@/lib/utils/format-order-details-text";
import {
  getOrder,
  updateOrderStatus,
  type Order,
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
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
      }).format(value);
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}

function stringValue(record: Record<string, unknown> | undefined, key: string) {
  const value = record?.[key];
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
}

function formatAttribute(value: unknown) {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function OrderDetail({ orderNumber }: { orderNumber: string }) {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [order, setOrder] = useState<Order | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [actionBusy, setActionBusy] = useState<"share" | "copy" | null>(null);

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
    const updated = await updateOrderStatus(orderNumber, payload, token);
    setOrder(updated);
    setNotice("Order status updated successfully.");
  }

  async function shareOrder() {
    if (!order || actionBusy) return;
    setActionBusy("share");
    setActionError(null);
    setNotice(null);
    try {
      const filename = `order-${order.orderNumber}.txt`;
      const blob = new Blob([formatOrderDetailsText(order)], { type: "text/plain;charset=utf-8" });
      const file = new File([blob], filename, { type: blob.type });
      let canShareFile = false;
      try {
        canShareFile = navigator.canShare?.({ files: [file] }) ?? false;
      } catch {
        // Browsers that reject the file probe can still download the text.
      }
      if (canShareFile && navigator.share) {
        await navigator.share({ title: `Order #${order.orderNumber}`, files: [file] });
        setNotice("Order shared successfully.");
      } else {
        const url = URL.createObjectURL(blob);
        try {
          const link = document.createElement("a");
          link.href = url;
          link.download = filename;
          document.body.appendChild(link);
          link.click();
          link.remove();
          setNotice("Order text file downloaded.");
        } finally {
          window.setTimeout(() => URL.revokeObjectURL(url), 0);
        }
      }
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === "AbortError")) {
        setActionError("Could not share or download this order. Please try again.");
      }
    } finally {
      setActionBusy(null);
    }
  }

  async function copyOrder() {
    if (!order || actionBusy) return;
    setActionBusy("copy");
    setActionError(null);
    setNotice(null);
    setCopied(false);
    try {
      const value = formatOrderDetailsText(order);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const input = document.createElement("textarea");
        input.value = value;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        try {
          input.select();
          if (!document.execCommand("copy")) throw new Error("Clipboard copy failed");
        } finally {
          input.remove();
        }
      }
      setCopied(true);
      setNotice("Order details copied to clipboard.");
    } catch {
      setActionError("Could not copy order details. Check clipboard permissions and try again.");
    } finally {
      setActionBusy(null);
    }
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
      {actionError && <div role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{actionError}</div>}
      <Card>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div><p className="text-sm text-muted">Order</p><h1 className="mt-1 text-2xl font-semibold">#{order.orderNumber}</h1><p className="mt-2 text-sm text-muted">Created {formatDate(order.createdAt)}</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" disabled={Boolean(actionBusy)} onClick={shareOrder}>{actionBusy === "share" ? "Sharing..." : "Share .txt"}</Button>
            <Button type="button" variant="secondary" disabled={Boolean(actionBusy)} onClick={copyOrder}>{actionBusy === "copy" ? "Copying..." : copied ? "Copied" : "Copy details"}</Button>
            <OrderStatusBadge status={order.status} />
          </div>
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
        <Card>
          <h2 className="text-lg font-semibold">Payment</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div><dt className="text-muted">Method</dt><dd className="font-medium">{formatEnumLabel(order.payment?.method)}</dd></div>
            <div><dt className="mb-1.5 text-muted">Status</dt><dd><PaymentStatusBadge status={order.payment?.status} /></dd></div>
            {order.payment?.onlineAmount !== undefined && <div><dt className="text-muted">Online Amount</dt><dd>{formatAmount(order.payment.onlineAmount)}</dd></div>}
            {order.payment?.codAmount !== undefined && <div><dt className="text-muted">COD Amount</dt><dd>{formatAmount(order.payment.codAmount)}</dd></div>}
            {order.payment?.merchantOrderId && <div><dt className="text-muted">Merchant Order ID</dt><dd className="break-all">{order.payment.merchantOrderId}</dd></div>}
            {order.payment?.paidAt && <div><dt className="text-muted">Paid At</dt><dd>{formatDate(order.payment.paidAt)}</dd></div>}
            {order.payment?.transactionId && <div><dt className="text-muted">Transaction ID</dt><dd className="break-all">{order.payment.transactionId}</dd></div>}
          </dl>
        </Card>
      </div>

      {order.items && order.items.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold">Items</h2>
          <div className="mt-4 divide-y divide-border">
            {order.items.map((item, index) => {
              const snapshot = item.variantSnapshot;
              const attributes = Object.entries(snapshot.attributes ?? {});
              return (
                <div key={`${snapshot.sku}-${index}`} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                  {snapshot.imageUrl ? <Image unoptimized src={snapshot.imageUrl} alt={snapshot.name} width={64} height={64} className="size-16 rounded-md border border-border object-cover" /> : <div className="flex size-16 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">No image</div>}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{snapshot.name}</p>
                    <p className="text-xs text-muted">SKU: {snapshot.sku}</p>
                    {attributes.length > 0 && <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">{attributes.map(([key, value]) => <div key={key} className="flex gap-1"><dt>{formatEnumLabel(key)}:</dt><dd>{formatAttribute(value)}</dd></div>)}</dl>}
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm"><span>Quantity: {item.quantity}</span><span>Unit price: {formatAmount(snapshot.price)}</span><span>Subtotal: {formatAmount(item.subtotal)}</span></div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {hasShipping && <Card><h2 className="text-lg font-semibold">Shipping</h2><div className="mt-4 text-sm">{recipient && <p className="font-medium">{recipient}</p>}{addressLines.map((line) => <p key={line}>{line}</p>)}{stringValue(address, "phone") && <p className="mt-2 text-muted">Phone: {stringValue(address, "phone")}</p>}</div></Card>}

      <Card>
        <h2 className="text-lg font-semibold">Pricing</h2>
        <dl className="mt-4 space-y-3 text-sm">{pricingRows.filter(([, value]) => value !== undefined).map(([label, value]) => <div key={label} className={`flex justify-between gap-4 ${label === "Grand Total" ? "border-t border-border pt-3 text-base font-semibold" : ""}`}><dt className={label === "Grand Total" ? "" : "text-muted"}>{label}</dt><dd>{formatAmount(value)}</dd></div>)}</dl>
        {order.appliedDiscount && (
          <div className="mt-5 border-t border-border pt-5">
            <h3 className="font-semibold">Applied Discount</h3>
            <dl className="mt-3 space-y-3 text-sm">
              <div><dt className="text-muted">Coupon</dt><dd className="font-medium">{order.appliedDiscount.title}</dd></div>
              <div><dt className="text-muted">Discount ID</dt><dd>{order.appliedDiscount.discountId}</dd></div>
              <div><dt className="text-muted">Type</dt><dd>{order.appliedDiscount.discountType === "PERCENTAGE" ? `${order.appliedDiscount.value}% Percentage` : `${formatAmount(order.appliedDiscount.value)} Amount`}</dd></div>
              <div><dt className="text-muted">Mode</dt><dd>{formatEnumLabel(order.appliedDiscount.discountMode)}</dd></div>
              <div><dt className="text-muted">Discount</dt><dd>{formatAmount(order.pricing?.discount ?? order.pricing?.discountAmount)}</dd></div>
            </dl>
          </div>
        )}
      </Card>

      {order.timeline && order.timeline.length > 0 && (
        <Card>
          <h2 className="text-lg font-semibold">Timeline</h2>
          <ol className="mt-4 space-y-4">
            {order.timeline.map((entry, index) => (
              <li key={`${entry.status}-${entry.timestamp}-${index}`} className="flex items-start justify-between gap-4 border-l-2 border-border pl-4">
                <OrderStatusBadge status={entry.status} />
                <time className="text-right text-sm text-muted" dateTime={entry.timestamp}>{formatDate(entry.timestamp)}</time>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
