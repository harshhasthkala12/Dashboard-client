import { apiRequest, ApiError } from "./client";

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
export const PAYMENT_METHODS = ["cod", "online", "partial_cod", "upi"] as const;
export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export type OrderVariantSnapshot = {
  sku: string;
  name: string;
  price: number;
  attributes?: Record<string, unknown>;
  imageUrl?: string;
};

export type OrderItem = {
  variantSnapshot: OrderVariantSnapshot;
  quantity: number;
  subtotal: number;
  // Legacy response fields retained while older persisted orders are migrated.
  name?: string;
  productName?: string;
  variant?: string;
  variantName?: string;
  sku?: string;
  unitPrice?: number;
  price?: number;
  imageUrl?: string;
  image?: { url?: string } | string;
  attributes?: Record<string, unknown>;
};

export type AppliedDiscount = {
  discountId: string;
  title: string;
  discountMode: "FLAT" | "UPTO";
  discountType: "AMOUNT" | "PERCENTAGE";
  value: number;
};

export type OrderTimelineEntry = {
  status: OrderStatus;
  timestamp: string;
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
    shippingFee?: number;
    tax?: number;
    taxAmount?: number;
    grandTotal?: number;
  };
  payment?: {
    method?: PaymentMethod;
    status?: PaymentStatus;
    onlineAmount?: number;
    codAmount?: number;
    merchantOrderId?: string;
    paidAt?: string;
    transactionId?: string;
  };
  appliedDiscount?: AppliedDiscount;
  status?: OrderStatus;
  timeline?: OrderTimelineEntry[];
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

export type OrdersCountResponse = { count: number };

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

export type UpdateOrderStatusPayload =
  | { status: OrderStatus; paymentStatus?: PaymentStatus }
  | { status?: OrderStatus; paymentStatus: PaymentStatus };

export type DeleteOrderResponse = {
  deleted: true;
  orderNumber: string;
};

export type DeleteOrdersByCustomerResponse = {
  deletedCount: number;
};

export function getOrdersCount(token: string, signal?: AbortSignal) {
  return apiRequest<OrdersCountResponse>("/orders/count", {
    token,
    signal,
  });
}

export function updateOrderStatus(
  orderNumber: string,
  payload: UpdateOrderStatusPayload,
  token: string,
) {
  return apiRequest<Order>(
    `/orders/${encodeURIComponent(orderNumber)}/status`,
    { method: "PATCH", body: payload, token },
  );
}

export function deleteOrder(orderNumber: string, token: string) {
  return apiRequest<DeleteOrderResponse>(
    `/orders/${encodeURIComponent(orderNumber)}`,
    { method: "DELETE", token },
  );
}

export function deleteOrdersByCustomer(customerName: string, token: string) {
  return apiRequest<DeleteOrdersByCustomerResponse>("/orders/by-customer", {
    method: "DELETE",
    body: { customerName },
    token,
  });
}

export function orderError(error: unknown) {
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
    if (error.status === 404) return "Order not found.";
  }
  return "Unable to complete the request. Check your connection and try again.";
}

export type ManualOrderAddress = {
  fullName: string;
  phone: string;
  email?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  landmark?: string;
};

export type CreateManualOrderPayload = {
  customer: { customerName: string; guestPhone: string; guestEmail?: string };
  shipping: ManualOrderAddress;
  billing: ManualOrderAddress;
  items: {
    variantSnapshot: OrderVariantSnapshot;
    quantity: number;
    subtotal: number;
  }[];
  pricing: { subtotal: number; discount: number; shippingFee: number; grandTotal: number; currency: "INR" };
  appliedDiscount?: AppliedDiscount;
  payment: {
    method: PaymentMethod;
    status: PaymentStatus;
    onlineAmount: number;
    codAmount: number;
    merchantOrderId?: string;
    paidAt?: string;
    transactionId?: string;
  };
  status: OrderStatus;
};

export function createManualOrder(payload: CreateManualOrderPayload, token: string) {
  return apiRequest<Order>("/orders/manual", { method: "POST", body: payload, token });
}
