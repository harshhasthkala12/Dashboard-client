import { apiRequest } from "./client";

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "failed",
  "returned",
  "refunded",
] as const;
export const PAYMENT_METHODS = ["cod", "partial_cod", "upi"] as const;
export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type OrderItem = {
  name?: string;
  productName?: string;
  variant?: string;
  variantName?: string;
  sku?: string;
  quantity?: number;
  unitPrice?: number;
  price?: number;
  subtotal?: number;
  imageUrl?: string;
  image?: { url?: string } | string;
};

export type Order = {
  _id?: string;
  orderNumber: string;
  customer?: {
    customerName?: string;
    guestEmail?: string;
    guestPhone?: string;
  };
  items?: OrderItem[];
  shipping?: Record<string, unknown>;
  shippingAddress?: Record<string, unknown>;
  address?: Record<string, unknown>;
  pricing?: {
    subtotal?: number;
    discount?: number;
    discountAmount?: number;
    shipping?: number;
    shippingAmount?: number;
    tax?: number;
    taxAmount?: number;
    grandTotal?: number;
  };
  payment?: {
    method?: PaymentMethod;
    status?: PaymentStatus;
  };
  status?: OrderStatus;
  createdAt?: string;
  updatedAt?: string;
};

export type OrderQueryParams = {
  page: number;
  limit: number;
  from?: string;
  to?: string;
  month?: string;
  minPrice?: number;
  maxPrice?: number;
  status?: OrderStatus;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  search?: string;
  sortBy?: "createdAt" | "pricing.grandTotal";
  sortOrder?: "asc" | "desc";
};

export type OrderListResponse = {
  orders: Order[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export function getOrders(
  params: OrderQueryParams,
  token: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return apiRequest<OrderListResponse>(`/orders?${query.toString()}`, {
    token,
    signal,
  });
}

export function getOrder(
  orderNumber: string,
  token: string,
  signal?: AbortSignal,
) {
  return apiRequest<Order>(`/orders/${encodeURIComponent(orderNumber)}`, {
    token,
    signal,
  });
}
