import { ApiError, apiRequest } from "./client";

export type ReviewImage = string;
export type ReviewProduct = {
  _id: string;
  productId: string;
  name: string;
  slug: string;
};
export type Review = {
  _id: string;
  product_id: ReviewProduct | null;
  customer_name: string;
  rating: number;
  comment: string;
  images: ReviewImage[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  updatedAt: string;
};
export type ReviewWriteResult = Omit<Review, "product_id"> & {
  product_id: string;
};
export type ReviewList = {
  reviews: Review[];
  total: number;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
export type CreateReviewPayload = {
  product_id: string;
  customer_name?: string;
  customer_id?: string;
  rating: number;
  comment: string;
  images?: ReviewImage[];
};
export type UpdateReviewPayload = Partial<
  Pick<CreateReviewPayload, "rating" | "comment" | "images">
>;

export function getReviews(
  params: {
    page?: number;
    limit?: number;
    product_id?: string;
    customer_name?: string;
  },
  token: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return apiRequest<ReviewList>(`/reviews/admin?${query}`, { token, signal });
}
export function createReview(payload: CreateReviewPayload, token: string) {
  return apiRequest<ReviewWriteResult>("/reviews/admin", {
    method: "POST",
    body: payload,
    token,
  });
}
export function updateReview(
  id: string,
  payload: UpdateReviewPayload,
  token: string,
) {
  return apiRequest<ReviewWriteResult>(`/reviews/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: payload,
    token,
  });
}
export function deleteReview(id: string, token: string) {
  return apiRequest<{ deleted: true; reviewId: string }>(
    `/reviews/${encodeURIComponent(id)}`,
    { method: "DELETE", token },
  );
}
export function moderateReview(id: string, status: 'approved' | 'rejected', token: string) {
  return apiRequest<ReviewWriteResult>(`/reviews/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: { status },
    token,
  });
}
export function uploadReviewImages(files: File[], token: string) {
  const body = new FormData();
  files.forEach((file) => body.append("images", file));
  return apiRequest<{ images: { url: string; path: string }[] }>(
    "/reviews/images",
    { method: "POST", body, token },
  );
}
export function reviewError(error: unknown) {
  if (error instanceof ApiError) {
    const data = error.data as
      | { message?: string | string[]; error?: { message?: string } }
      | string
      | null;
    if (typeof data === "string") return data;
    if (Array.isArray(data?.message)) return data.message.join(" ");
    if (typeof data?.message === "string") return data.message;
    if (typeof data?.error?.message === "string") return data.error.message;
    if (error.status === 401 || error.status === 403)
      return "Your session is no longer authorized. Please sign in again.";
  }
  return "Unable to complete the request. Try again.";
}
