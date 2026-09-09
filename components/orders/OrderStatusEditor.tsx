"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  orderError,
  type OrderStatus,
  type PaymentStatus,
  type UpdateOrderStatusPayload,
} from "@/lib/api/orders";
import { formatEnumLabel } from "./OrderBadges";

const selectClass =
  "mt-1.5 min-h-11 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted";

export function OrderStatusEditor({
  status,
  paymentStatus,
  onSave,
  onCancel,
}: {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  onSave: (payload: UpdateOrderStatusPayload) => Promise<void>;
  onCancel?: () => void;
}) {
  const orderStatusId = useId();
  const paymentStatusId = useId();
  const savingRef = useRef(false);
  const [selectedStatus, setSelectedStatus] = useState<OrderStatus>(
    status ?? "pending",
  );
  const [selectedPaymentStatus, setSelectedPaymentStatus] =
    useState<PaymentStatus>(paymentStatus ?? "pending");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const statusChanged = selectedStatus !== (status ?? "pending");
  const paymentChanged =
    selectedPaymentStatus !== (paymentStatus ?? "pending");
  const hasChanges = statusChanged || paymentChanged;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hasChanges || savingRef.current) return;
    const payload: UpdateOrderStatusPayload = statusChanged
      ? {
          status: selectedStatus,
          ...(paymentChanged ? { paymentStatus: selectedPaymentStatus } : {}),
        }
      : { paymentStatus: selectedPaymentStatus };
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave(payload);
    } catch (cause) {
      setError(orderError(cause));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-busy={saving}>
      <fieldset disabled={saving} className="grid gap-4 sm:grid-cols-2">
        <label htmlFor={orderStatusId} className="text-sm font-medium">
          Order Status
          <select
            id={orderStatusId}
            className={selectClass}
            value={selectedStatus}
            onChange={(event) => {
              setSelectedStatus(event.target.value as OrderStatus);
              setError(null);
            }}
          >
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>
                {formatEnumLabel(value)}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={paymentStatusId} className="text-sm font-medium">
          Payment Status
          <select
            id={paymentStatusId}
            className={selectClass}
            value={selectedPaymentStatus}
            onChange={(event) => {
              setSelectedPaymentStatus(event.target.value as PaymentStatus);
              setError(null);
            }}
          >
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>
                {formatEnumLabel(value)}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      {error && (
        <p
          role="alert"
          className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={!hasChanges || saving}>
          {saving && (
            <span
              aria-hidden="true"
              className="mr-2 size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
            />
          )}
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </form>
  );
}
