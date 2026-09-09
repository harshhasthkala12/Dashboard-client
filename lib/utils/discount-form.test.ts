import { describe, expect, it, vi } from "vitest";
import { discountFormValues, discountPayload, toLocalDateTime, validateDiscountForm, type DiscountFormValues } from "./discount-form";
import type { Discount } from "../api/discounts";

vi.mock("../api/config", () => ({ API_BASE_URL: "https://api.example.com" }));

const form = (): DiscountFormValues => ({ title: " Diwali Offer ", discountMode: "FLAT", discountType: "AMOUNT", value: "500", startAt: "2026-10-01T10:00", endAt: "2026-10-10T10:00" });

describe("discount form validation", () => {
  it("trims title and sends only editable DTO fields with UTC dates", () => {
    const values = form();
    expect(discountPayload(values)).toEqual({ title: "Diwali Offer", discountMode: "FLAT", discountType: "AMOUNT", value: 500, startAt: new Date(values.startAt).toISOString(), endAt: new Date(values.endAt).toISOString() });
  });
  it.each(["", "0", "-1", "NaN", "Infinity"])("rejects invalid value %s", (value) => {
    expect(validateDiscountForm({ ...form(), value }).value).toBeTruthy();
  });
  it("limits percentages while allowing amounts over 100", () => {
    expect(validateDiscountForm({ ...form(), discountType: "PERCENTAGE" }).value).toBeTruthy();
    expect(validateDiscountForm({ ...form(), discountType: "PERCENTAGE", value: "100" })).toEqual({});
    expect(validateDiscountForm({ ...form(), value: "1.25" })).toEqual({});
  });
  it.each(["", "invalid", "2026-10-01T10:00", "2026-09-30T10:00"])("rejects missing or reversed end date %s", (endAt) => {
    expect(validateDiscountForm({ ...form(), endAt }).endAt).toBeTruthy();
  });
  it("reports all required fields inline", () => {
    expect(Object.keys(validateDiscountForm(discountFormValues())).sort()).toEqual(["endAt", "startAt", "title", "value"]);
    expect(validateDiscountForm({ ...form(), title: "   " }).title).toBeTruthy();
  });
  it("round-trips saved timestamps without shifting timezone or losing precision", () => {
    const iso = "2026-10-01T10:20:30.123Z";
    expect(new Date(toLocalDateTime(iso)).toISOString()).toBe(iso);
    const discount = { ...discountPayload(form()), startAt: iso } as Discount;
    expect(discountPayload(discountFormValues(discount)).startAt).toBe(iso);
  });
});
