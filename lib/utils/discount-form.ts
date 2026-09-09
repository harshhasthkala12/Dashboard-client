import { DISCOUNT_MODES, DISCOUNT_TYPES, type Discount, type DiscountMode, type DiscountPayload, type DiscountType } from "../api/discounts";

export type DiscountFormValues = {
  title: string; discountMode: DiscountMode; discountType: DiscountType;
  value: string; startAt: string; endAt: string;
};
export type DiscountFormErrors = Partial<Record<keyof DiscountFormValues, string>>;

// datetime-local uses the operator's local time; the API receives UTC instants.
export function toLocalDateTime(iso: string) {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "";
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}
export function discountFormValues(discount?: Discount): DiscountFormValues {
  return discount ? { title: discount.title, discountMode: discount.discountMode, discountType: discount.discountType, value: String(discount.value), startAt: toLocalDateTime(discount.startAt), endAt: toLocalDateTime(discount.endAt) } : { title: "", discountMode: "FLAT", discountType: "AMOUNT", value: "", startAt: "", endAt: "" };
}
export function validateDiscountForm(form: DiscountFormValues): DiscountFormErrors {
  const errors: DiscountFormErrors = {};
  if (!form.title.trim()) errors.title = "Enter a title.";
  if (!DISCOUNT_MODES.includes(form.discountMode)) errors.discountMode = "Select Flat or Up To.";
  if (!DISCOUNT_TYPES.includes(form.discountType)) errors.discountType = "Select Amount or Percentage.";
  const value = Number(form.value);
  if (!form.value.trim() || !Number.isFinite(value) || value < 1) errors.value = "Value must be at least 1.";
  else if (form.discountType === "PERCENTAGE" && value > 100) errors.value = "Percentage must be between 1 and 100.";
  const start = new Date(form.startAt).getTime();
  const end = new Date(form.endAt).getTime();
  if (!form.startAt || !Number.isFinite(start)) errors.startAt = "Enter a valid start date and time.";
  if (!form.endAt || !Number.isFinite(end)) errors.endAt = "Enter a valid end date and time.";
  else if (Number.isFinite(start) && end <= start) errors.endAt = "End date and time must be after the start.";
  return errors;
}
export function discountPayload(form: DiscountFormValues): DiscountPayload {
  if (Object.keys(validateDiscountForm(form)).length) throw new Error("Invalid discount form.");
  return { title: form.title.trim(), discountMode: form.discountMode, discountType: form.discountType, value: Number(form.value), startAt: new Date(form.startAt).toISOString(), endAt: new Date(form.endAt).toISOString() };
}
