import type { Product } from "./products";
import { ApiError, apiRequest } from "./client";

export type WishlistProduct = Pick<
  Product,
  | "_id"
  | "productId"
  | "name"
  | "category"
  | "images"
  | "pricing"
  | "status"
  | "isAvailable"
  | "isFeatured"
>;

export type Customer = {
  _id: string;
  name: string;
  phone: string;
  createdAt: string;
  updatedAt: string;
  ordersCount: number;
  wishlistCount: number;
  wishlist: WishlistProduct[];
};

export type CustomerWishlist = {
  customer: Pick<Customer, "_id" | "name" | "phone">;
  products: WishlistProduct[];
};

export function getCustomers(token: string, signal?: AbortSignal) {
  return apiRequest<Customer[]>("/admin/customers", { token, signal });
}

export function getCustomerWishlist(
  customerId: string,
  token: string,
  signal?: AbortSignal,
) {
  return apiRequest<CustomerWishlist>(
    `/admin/customers/${encodeURIComponent(customerId)}/wishlist`,
    { token, signal },
  );
}

export function customerError(error: unknown) {
  if (error instanceof ApiError) {
    const data = error.data as
      | { message?: string | string[]; error?: { message?: string } }
      | string
      | null;

    if (typeof data === "string") return data;
    if (Array.isArray(data?.message)) return data.message.join(" ");
    if (typeof data?.message === "string") return data.message;
    if (typeof data?.error?.message === "string") return data.error.message;
    if (error.status === 401 || error.status === 403) {
      return "Your session is no longer authorized. Please sign in again.";
    }
    if (error.status === 404) return "Customer not found.";
  }

  return "Unable to complete the request. Check your connection and try again.";
}
