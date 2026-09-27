"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { createManualOrder, ORDER_STATUSES, PAYMENT_METHODS, PAYMENT_STATUSES, type ManualOrderAddress, type Order } from "@/lib/api/orders";
import { buildManualOrderPayload, calculateManualPricing, emptyItem, initialManualOrder, manualOrderError } from "@/lib/utils/manual-order";
import { formatEnumLabel } from "./OrderBadges";
import { formatMoney, ManualOrderItem, selectClass } from "./ManualOrderItem";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <Card><h3 className="mb-5 text-lg font-semibold">{title}</h3>{children}</Card>;
}

function paymentMethodLabel(value: string) {
  if (value === "cod") return "COD";
  if (value === "partial_cod") return "Partial COD";
  if (value === "upi") return "UPI";
  return formatEnumLabel(value);
}

function AddressFields({ prefix, value, onChange }: { prefix: string; value: ManualOrderAddress; onChange: (address: ManualOrderAddress) => void }) {
  const fields = [
    ["fullName", "Full name", true, "text"], ["phone", "Phone", true, "tel"], ["email", "Email (optional)", false, "email"],
    ["addressLine1", "Address line 1", true, "text"], ["addressLine2", "Address line 2 (optional)", false, "text"],
    ["city", "City", true, "text"], ["state", "State", true, "text"], ["postalCode", "Postal code", true, "text"],
    ["country", "Country", true, "text"], ["landmark", "Landmark (optional)", false, "text"],
  ] as const;
  return <div className="grid gap-4 sm:grid-cols-2">{fields.map(([key, label, required, type]) => <Input key={key} id={`${prefix}-${key}`} label={`${label}${required ? " *" : ""}`} required={required} type={type} value={value[key] ?? ""} onChange={(event) => onChange({ ...value, [key]: event.target.value })} />)}</div>;
}

export function ManualOrderModal({ token, onClose, onCreated }: { token: string; onClose: () => void; onCreated: (order: Order) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef(false);
  const nextKey = useRef(1);
  const [form, setForm] = useState(initialManualOrder);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const element = dialog.current!;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    element.showModal();
    document.body.style.overflow = "hidden";
    return () => { element.close(); document.body.style.overflow = overflow; previousFocus?.focus(); };
  }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  let pricing: ReturnType<typeof calculateManualPricing>["pricing"] | null = null;
  let pricingError = "";
  try { pricing = calculateManualPricing(form.items, form.discount, form.shippingFee).pricing; }
  catch (cause) { pricingError = manualOrderError(cause); }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submittingRef.current) return;
    setError(null);
    let payload;
    try { payload = buildManualOrderPayload(form); }
    catch (cause) { setError(manualOrderError(cause)); return; }
    submittingRef.current = true;
    setSubmitting(true);
    try { const order = await createManualOrder(payload, token); onCreated(order); }
    catch (cause) { setError(manualOrderError(cause)); }
    finally { submittingRef.current = false; setSubmitting(false); }
  }

  return <dialog ref={dialog} aria-labelledby="manual-order-title" onCancel={(event) => { event.preventDefault(); if (!submittingRef.current) onClose(); }} className="fixed inset-0 m-auto h-dvh max-h-dvh w-full max-w-none overflow-y-auto bg-background text-foreground backdrop:bg-black/40 sm:h-[92dvh] sm:max-w-6xl sm:rounded-lg sm:border sm:border-border sm:shadow-xl">
    <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-surface px-5 py-4"><div><h2 id="manual-order-title" className="text-xl font-semibold">Add Offline Order</h2><p className="mt-1 text-sm text-muted">Enter customer, delivery, and payment details. Prices are in INR.</p></div><Button type="button" variant="secondary" disabled={submitting} onClick={onClose}>Close</Button></div>
    <form onSubmit={submit} className="p-4 sm:p-5" aria-busy={submitting}>
      {error && <div ref={errorRef} tabIndex={-1} role="alert" className="mb-5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{error}</div>}
      <fieldset disabled={submitting} className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-5">
          <Section title="Customer details"><div className="grid gap-4 sm:grid-cols-2">
            <Input id="manual-customer-name" label="Customer name *" required autoFocus value={form.customerName} onChange={(event) => setForm({ ...form, customerName: event.target.value })} />
            <Input id="manual-customer-phone" label="Phone number *" required type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
            <Input id="manual-customer-email" label="Email (optional)" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </div></Section>
          <Section title="Shipping address"><Button type="button" variant="secondary" className="mb-4 w-full sm:w-auto" onClick={() => setForm({ ...form, shipping: { ...form.shipping, fullName: form.customerName, phone: form.phone, email: form.email } })}>Use customer contact details</Button><AddressFields prefix="shipping" value={form.shipping} onChange={(shipping) => setForm({ ...form, shipping })} /></Section>
          <Section title="Billing address"><label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={form.sameBilling} onChange={(event) => setForm({ ...form, sameBilling: event.target.checked })} className="size-4 accent-primary" />Billing address same as shipping</label>{!form.sameBilling && <div className="mt-5"><AddressFields prefix="billing" value={form.billing} onChange={(billing) => setForm({ ...form, billing })} /></div>}</Section>
          <Section title="Order items"><div className="space-y-4">{form.items.map((item, index) => <ManualOrderItem key={item.key} item={item} index={index} token={token} disabled={submitting} canRemove={form.items.length > 1} onChange={(updated) => setForm((current) => ({ ...current, items: current.items.map((entry) => entry.key === item.key ? updated : entry) }))} onRemove={() => setForm((current) => ({ ...current, items: current.items.filter((entry) => entry.key !== item.key) }))} />)}</div><Button type="button" variant="secondary" className="mt-4 w-full sm:w-auto" onClick={() => { const item = emptyItem(nextKey.current++); setForm((current) => ({ ...current, items: [...current.items, item] })); }}>+ Add Item</Button></Section>
          <Section title="Applied discount (optional)">
            <label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={form.appliedDiscount.enabled} onChange={(event) => setForm({ ...form, appliedDiscount: { ...form.appliedDiscount, enabled: event.target.checked } })} className="size-4 accent-primary" />Attach coupon metadata to this order</label>
            {form.appliedDiscount.enabled && <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input id="manual-discount-id" label="Discount ID *" required value={form.appliedDiscount.discountId} onChange={(event) => setForm({ ...form, appliedDiscount: { ...form.appliedDiscount, discountId: event.target.value } })} />
              <Input id="manual-discount-title" label="Coupon title *" required value={form.appliedDiscount.title} onChange={(event) => setForm({ ...form, appliedDiscount: { ...form.appliedDiscount, title: event.target.value } })} />
              <label className="text-sm font-medium">Discount mode<select className={selectClass} value={form.appliedDiscount.discountMode} onChange={(event) => setForm({ ...form, appliedDiscount: { ...form.appliedDiscount, discountMode: event.target.value as typeof form.appliedDiscount.discountMode } })}><option value="FLAT">Flat</option><option value="UPTO">Up to</option></select></label>
              <label className="text-sm font-medium">Discount type<select className={selectClass} value={form.appliedDiscount.discountType} onChange={(event) => setForm({ ...form, appliedDiscount: { ...form.appliedDiscount, discountType: event.target.value as typeof form.appliedDiscount.discountType } })}><option value="AMOUNT">Amount</option><option value="PERCENTAGE">Percentage</option></select></label>
              <Input id="manual-discount-value" label={`Discount value${form.appliedDiscount.discountType === "PERCENTAGE" ? " (%)" : " (₹)"} *`} type="number" min="1" max={form.appliedDiscount.discountType === "PERCENTAGE" ? 100 : undefined} step="0.01" required value={form.appliedDiscount.value} onChange={(event) => setForm({ ...form, appliedDiscount: { ...form.appliedDiscount, value: event.target.value } })} />
              <p className="self-end pb-2 text-xs text-muted">The summary discount must match these coupon details.</p>
            </div>}
          </Section>
          <Section title="Payment"><div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Payment method<select className={selectClass} value={form.paymentMethod} onChange={(event) => setForm({ ...form, paymentMethod: event.target.value as typeof form.paymentMethod })}>{PAYMENT_METHODS.map((value) => <option key={value} value={value}>{paymentMethodLabel(value)}</option>)}</select></label>
            <label className="text-sm font-medium">Payment status<select className={selectClass} value={form.paymentStatus} onChange={(event) => setForm({ ...form, paymentStatus: event.target.value as typeof form.paymentStatus })}>{PAYMENT_STATUSES.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}</select></label>
            {form.paymentMethod === "partial_cod" && <>
              <Input id="manual-online-amount" label="Online amount (₹) *" type="number" min="0.01" step="0.01" required value={form.onlineAmount} onChange={(event) => setForm({ ...form, onlineAmount: event.target.value })} />
              <Input id="manual-cod-amount" label="COD amount (₹) *" type="number" min="0.01" step="0.01" required value={form.codAmount} onChange={(event) => setForm({ ...form, codAmount: event.target.value })} />
            </>}
            <Input id="manual-merchant-order" label="Merchant order ID (optional)" value={form.merchantOrderId} onChange={(event) => setForm({ ...form, merchantOrderId: event.target.value })} />
            <Input id="manual-transaction" label="Transaction ID (optional)" value={form.transactionId} onChange={(event) => setForm({ ...form, transactionId: event.target.value })} />
            {(form.paymentStatus === "paid" || form.paymentStatus === "refunded") && <Input id="manual-paid-at" label="Paid at (optional)" type="datetime-local" value={form.paidAt} onChange={(event) => setForm({ ...form, paidAt: event.target.value })} />}
          </div></Section>
          <Section title="Order status"><label className="text-sm font-medium">Status<select className={selectClass} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as typeof form.status })}>{ORDER_STATUSES.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}</select></label></Section>
        </div>
        <aside className="min-w-0 lg:sticky lg:top-28 lg:self-start"><Card><h3 className="text-lg font-semibold">Order summary</h3><p className="mt-1 text-sm text-muted">{form.items.length} line {form.items.length === 1 ? "item" : "items"}</p><div className="mt-5 space-y-4">
          <div className="flex justify-between gap-3 text-sm"><span>Subtotal</span><span>{pricing ? formatMoney(pricing.subtotal) : "—"}</span></div>
          <Input id="manual-discount" label="Discount (₹)" type="number" min="0" step="0.01" required value={form.discount} onChange={(event) => setForm({ ...form, discount: event.target.value })} />
          <Input id="manual-shipping-fee" label="Shipping (₹)" type="number" min="0" step="0.01" required value={form.shippingFee} onChange={(event) => setForm({ ...form, shippingFee: event.target.value })} />
          <div aria-live="polite" className="flex justify-between gap-3 border-t border-border pt-4 font-semibold"><span>Grand total</span><span>{pricing ? formatMoney(pricing.grandTotal) : "—"}</span></div>
          {!pricing && <p className="text-xs text-danger">{pricingError}</p>}
          <Button type="submit" className="w-full" disabled={submitting || !token}>{submitting && <span aria-hidden="true" className="mr-2 size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{submitting ? "Creating order..." : "Create Offline Order"}</Button>
          <Button type="button" variant="secondary" className="w-full" onClick={onClose}>Cancel</Button>
        </div></Card></aside>
      </fieldset>
    </form>
  </dialog>;
}
