import { apiRequest, ApiError } from "./client";

export const DISCOUNT_MODES = ["FLAT", "UPTO"] as const;
export const DISCOUNT_TYPES = ["AMOUNT", "PERCENTAGE"] as const;
export const DISCOUNT_STATUSES = ["ACTIVE", "STOPPED", "EXPIRED", "SCHEDULED"] as const;
export type DiscountMode = (typeof DISCOUNT_MODES)[number];
export type DiscountType = (typeof DISCOUNT_TYPES)[number];
export type DiscountStatus = (typeof DISCOUNT_STATUSES)[number];
export type DiscountPayload = {
  title: string;
  discountMode: DiscountMode;
  discountType: DiscountType;
  value: number;
  startAt: string;
  endAt: string;
};
export type Discount = DiscountPayload & {
  _id: string;
  discountId: string;
  status: DiscountStatus;
  createdAt: string;
  updatedAt: string;
};
export type DiscountQuery = {
  page: number;
  limit: number;
  search?: string;
  status?: DiscountStatus;
  sortBy?: "createdAt" | "startAt";
  sortOrder?: "asc" | "desc";
};
export type DiscountListResponse = {
  discounts: Discount[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
};

export function getDiscounts(params: DiscountQuery, token: string, signal?: AbortSignal) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return apiRequest<DiscountListResponse>(`/discounts?${query}`, { token, signal });
}
export function createDiscount(payload: DiscountPayload, token: string) {
  return apiRequest<Discount>("/discounts", { method: "POST", body: payload, token });
}
export function updateDiscount(id: string, payload: DiscountPayload, token: string) {
  return apiRequest<Discount>(`/discounts/${encodeURIComponent(id)}`, { method: "PATCH", body: payload, token });
}
export function stopDiscount(id: string, token: string) {
  return apiRequest<Discount>(`/discounts/${encodeURIComponent(id)}/stop`, { method: "PATCH", token });
}
export function deleteDiscount(id: string, token: string) {
  return apiRequest<unknown>(`/discounts/${encodeURIComponent(id)}`, { method: "DELETE", token });
}
export function discountError(error: unknown) {
  if (error instanceof ApiError) {
    const data = error.data as { message?: string | string[]; error?: { message?: string } } | null;
    if (Array.isArray(data?.message)) return data.message.join(" ");
    if (typeof data?.message === "string") return data.message;
    if (typeof data?.error?.message === "string") return data.error.message;
    if (error.status === 401 || error.status === 403) return "Your session is no longer authorized. Please sign in again.";
    if (error.status === 404) return "Discount not found. Refresh the list and try again.";
  }
  return "Unable to complete the request. Check your connection and try again.";
}
