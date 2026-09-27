import { ApiError, apiRequest } from "./client";
import {
  getProducts,
  type Product,
  type ProductImage,
  type ProductStatus,
} from "./products";

export type HamperStatus = ProductStatus;
export type HamperImage = ProductImage;

export interface HamperCustomization {
  text: boolean;
  images: boolean;
  spotifyLink: boolean;
}

export interface HamperProduct {
  _id: string;
  productId: string;
  name: string;
  images: ProductImage[];
  pricing: number;
  status: ProductStatus;
  isAvailable: boolean;
  sku?: string;
}

export interface HamperItem {
  product: HamperProduct;
  quantity: number;
  customization: HamperCustomization;
}

export interface HamperSummaryRecord {
  _id: string;
  hamperId: string;
  name: string;
  slug: string;
  shortDescription?: string;
  images: HamperImage[];
  pricing: number;
  status: HamperStatus;
  isAvailable: boolean;
  isFeatured: boolean;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Hamper extends HamperSummaryRecord {
  longDescription?: string;
  items: HamperItem[];
}

export interface HamperWriteItem {
  product: string;
  quantity: number;
  customization: HamperCustomization;
}

export interface CreateHamperPayload {
  hamperId?: string;
  name: string;
  slug: string;
  shortDescription?: string;
  longDescription?: string;
  images: HamperImage[];
  products: HamperWriteItem[];
  pricing: number;
  tags: string[];
  status: HamperStatus;
  isAvailable: boolean;
  isFeatured: boolean;
}

export type UpdateHamperPayload = Omit<CreateHamperPayload, "hamperId">;

export type HamperQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  status?: HamperStatus;
  isAvailable?: boolean;
  isFeatured?: boolean;
  sortBy?: "createdAt" | "pricing" | "name";
  sortOrder?: "asc" | "desc";
};

export type HampersResponse = {
  hampers: HamperSummaryRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type HamperErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "HAMPER_NOT_FOUND"
  | "HAMPER_CONFLICT"
  | "INTERNAL_SERVER_ERROR";

type HamperSuccessResponse<T> = {
  success: true;
  timestamp: string;
  data: T;
};

type HamperErrorResponse = {
  success: false;
  timestamp: string;
  error: { code: HamperErrorCode; message: string };
};

const HAMPER_ERROR_CODES: HamperErrorCode[] = [
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "HAMPER_NOT_FOUND",
  "HAMPER_CONFLICT",
  "INTERNAL_SERVER_ERROR",
];

function hamperData<T>(request: Promise<HamperSuccessResponse<T>>) {
  return request.then((response) => response.data);
}

export function getHamperError(error: unknown) {
  if (!(error instanceof ApiError)) return null;
  const body = error.data;
  if (
    typeof body !== "object" ||
    body === null ||
    !("success" in body) ||
    body.success !== false ||
    !("error" in body) ||
    typeof body.error !== "object" ||
    body.error === null ||
    !("code" in body.error) ||
    !("message" in body.error) ||
    typeof body.error.code !== "string" ||
    !HAMPER_ERROR_CODES.includes(body.error.code as HamperErrorCode) ||
    typeof body.error.message !== "string"
  ) return null;
  return body.error as HamperErrorResponse["error"];
}

export function getHampers(
  params: HamperQueryParams,
  token: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  const suffix = query.size ? `?${query.toString()}` : "";
  return hamperData(apiRequest<HamperSuccessResponse<HampersResponse>>(
    `/admin/hampers${suffix}`,
    { token, signal },
  ));
}

export function getHamper(id: string, token: string, signal?: AbortSignal) {
  return hamperData(apiRequest<HamperSuccessResponse<Hamper>>(
    `/admin/hampers/${encodeURIComponent(id)}`,
    { token, signal },
  ));
}

export function createHamper(payload: CreateHamperPayload, token: string) {
  return hamperData(apiRequest<HamperSuccessResponse<Hamper>>("/admin/hampers", {
    method: "POST",
    body: payload,
    token,
  }));
}

export function updateHamper(
  id: string,
  payload: UpdateHamperPayload,
  token: string,
) {
  return hamperData(apiRequest<HamperSuccessResponse<Hamper>>(
    `/admin/hampers/${encodeURIComponent(id)}`,
    { method: "PATCH", body: payload, token },
  ));
}

export function deleteHamper(id: string, token: string) {
  return hamperData(apiRequest<HamperSuccessResponse<HamperSummaryRecord>>(
    `/admin/hampers/${encodeURIComponent(id)}`,
    { method: "DELETE", token },
  ));
}

export async function searchProducts(
  search: string,
  token: string,
  signal?: AbortSignal,
): Promise<Product[]> {
  const response = await getProducts(
    { page: 1, limit: 10, search, status: "active", isAvailable: true },
    token,
    signal,
  );
  return response.products;
}
