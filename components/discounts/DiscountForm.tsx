"use client";

import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { createDiscount, updateDiscount, discountError, type Discount } from "@/lib/api/discounts";
import { discountFormValues, discountPayload, validateDiscountForm, type DiscountFormValues, type DiscountFormErrors } from "@/lib/utils/discount-form";
import { DiscountDialog } from "./DiscountDialog";

const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:text-muted";

export function DiscountForm({ discount, token, onClose, onSaved }: { discount?: Discount; token: string; onClose: () => void; onSaved: (discount: Discount) => void }) {
  const [form, setForm] = useState(() => discountFormValues(discount));
  const [errors, setErrors] = useState<DiscountFormErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);

  function change<K extends keyof DiscountFormValues>(key: K, value: DiscountFormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current) return;
    const validation = validateDiscountForm(form);
    setErrors(validation);
    setError(null);
    if (Object.keys(validation).length) {
      const key = Object.keys(validation)[0];
      formRef.current?.querySelector<HTMLElement>(`[name="${key}"]`)?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const payload = discountPayload(form);
      const saved = discount ? await updateDiscount(discount.discountId, payload, token) : await createDiscount(payload, token);
      onSaved(saved);
    } catch (cause) { setError(discountError(cause)); }
    finally { savingRef.current = false; setSaving(false); }
  }

  return <DiscountDialog title={discount ? `Edit ${discount.discountId}` : "Create Discount"} busy={saving} onClose={onClose}>
    <form ref={formRef} noValidate onSubmit={submit} aria-busy={saving}>
      {error && <p role="alert" className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{error}</p>}
      {discount?.status === "STOPPED" && <p className="mb-4 text-sm text-muted">This discount is stopped. Editing it will not restart it.</p>}
      <fieldset disabled={saving} className="min-w-0 space-y-4">
        <Input id="discount-title" name="title" label="Title *" autoFocus required value={form.title} error={errors.title} onChange={(event) => change("title", event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label htmlFor="discount-mode" className="mb-1.5 block text-sm font-medium">Mode *</label><select id="discount-mode" name="discountMode" className={fieldClass} value={form.discountMode} aria-invalid={Boolean(errors.discountMode)} aria-describedby={errors.discountMode ? "discount-mode-error" : undefined} onChange={(event) => change("discountMode", event.target.value as DiscountFormValues["discountMode"])}><option value="FLAT">Flat</option><option value="UPTO">Up To</option></select>{errors.discountMode && <p id="discount-mode-error" className="mt-1.5 text-xs text-danger">{errors.discountMode}</p>}</div>
          <div><label htmlFor="discount-type" className="mb-1.5 block text-sm font-medium">Type *</label><select id="discount-type" name="discountType" className={fieldClass} value={form.discountType} aria-invalid={Boolean(errors.discountType)} aria-describedby={errors.discountType ? "discount-type-error" : undefined} onChange={(event) => change("discountType", event.target.value as DiscountFormValues["discountType"])}><option value="AMOUNT">Amount</option><option value="PERCENTAGE">Percentage</option></select>{errors.discountType && <p id="discount-type-error" className="mt-1.5 text-xs text-danger">{errors.discountType}</p>}</div>
        </div>
        <Input id="discount-value" name="value" label={form.discountType === "AMOUNT" ? "Value (₹) *" : "Value (%) *"} type="number" min="1" max={form.discountType === "PERCENTAGE" ? 100 : undefined} step="any" required value={form.value} error={errors.value} onChange={(event) => change("value", event.target.value)} />
        <p className="text-xs text-muted">Dates and times use your local timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id="discount-start" name="startAt" label="Start date and time *" type="datetime-local" step="0.001" required value={form.startAt} error={errors.startAt} onChange={(event) => change("startAt", event.target.value)} />
          <Input id="discount-end" name="endAt" label="End date and time *" type="datetime-local" step="0.001" required value={form.endAt} error={errors.endAt} onChange={(event) => change("endAt", event.target.value)} />
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" disabled={saving || !token}>{saving && <span aria-hidden="true" className="mr-2 size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{saving ? "Saving..." : discount ? "Save Changes" : "Create Discount"}</Button></div>
      </fieldset>
    </form>
  </DiscountDialog>;
}
