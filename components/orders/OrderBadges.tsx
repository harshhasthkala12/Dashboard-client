import type { OrderStatus, PaymentStatus } from "@/lib/api/orders";

export function formatEnumLabel(value?: string) {
  if (!value) return "—";
  return value
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function OrderStatusBadge({ status }: { status?: OrderStatus }) {
  const style =
    status === "delivered" || status === "confirmed"
      ? "bg-green-50 text-success"
      : status === "cancelled" || status === "failed"
        ? "bg-red-50 text-danger"
        : status === "pending"
          ? "bg-amber-50 text-warning"
          : "bg-gray-100 text-muted";
  return (
    <span className={`rounded-full px-2 py-1 text-xs font-medium ${style}`}>
      {formatEnumLabel(status)}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status?: PaymentStatus }) {
  const style =
    status === "paid"
      ? "bg-green-50 text-success"
      : status === "failed"
        ? "bg-red-50 text-danger"
        : status === "pending"
          ? "bg-amber-50 text-warning"
          : "bg-gray-100 text-muted";
  return (
    <span className={`rounded-full px-2 py-1 text-xs font-medium ${style}`}>
      {formatEnumLabel(status)}
    </span>
  );
}
