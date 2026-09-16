import { ApiError, apiRequest } from "./client";

export type ProductStatus = "draft" | "active" | "inactive" | "archived";
export interface ProductImage { url: string; altText?: string; position: number }
export interface ProductVariant {
  _id?: string;
  sku: string;
  name: string;
  attributes: Record<string, string>;
  price?: number;
  imageUrl?: string;
  isActive: boolean;
}
export interface ProductAttribute { name: string; values: string[] }
export interface ProductCustomization {
  text: boolean;
  images: boolean;
  spotifyLink: boolean;
}
export interface ProductSeo {
  title?: string;
  description?: string;
  keywords: string[];
  canonicalUrl?: string;
}
export interface ProductRating {
  average: number;
  distribution: Record<string, number>;
}
export interface Product {
  _id: string;
  productId: string;
  name: string;
  slug: string;
  shortDescription?: string;
  longDescription?: string;
  category: string;
  images: ProductImage[];
  variants: ProductVariant[];
  attributes: ProductAttribute[];
  customization: ProductCustomization;
  pricing: number;
  seo: ProductSeo;
  status: ProductStatus;
  tags: string[];
  ratings: ProductRating;
  reviewCount: number;
  isAvailable: boolean;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
}
type ProductWriteFields = {
  name: string;
  slug: string;
  shortDescription?: string;
  longDescription?: string;
  category: string;
  images: ProductImage[];
  variants: ProductVariant[];
  attributes: ProductAttribute[];
  customization: ProductCustomization;
  pricing: number;
  seo: ProductSeo;
  status: ProductStatus;
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
};
export type CreateProductPayload = ProductWriteFields & { productId: string };
export type UpdateProductPayload = ProductWriteFields;
export type ProductQueryParams = {
  page?: number;
  limit?: number;
  search?: string;
  category?: string;
  status?: ProductStatus;
  isAvailable?: boolean;
  isFeatured?: boolean;
  minPrice?: number;
  maxPrice?: number;
  sortBy?: "createdAt" | "pricing" | "name";
  sortOrder?: "asc" | "desc";
};
export type ProductsResponse = {
  products: Product[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};
export type ProductStats = { totalProducts: number; activeProducts: number };
export type UploadedImage = { url: string; path: string };
export type ProductErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "PRODUCT_NOT_FOUND"
  | "PRODUCT_CONFLICT"
  | "INTERNAL_SERVER_ERROR";
export type ProductSuccessResponse<T> = {
  success: true;
  timestamp: string;
  data: T;
};
export type ProductErrorResponse = {
  success: false;
  timestamp: string;
  error: { code: ProductErrorCode; message: string };
};

const PRODUCT_ERROR_CODES: ProductErrorCode[] = [
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "PRODUCT_NOT_FOUND",
  "PRODUCT_CONFLICT",
  "INTERNAL_SERVER_ERROR",
];

function productData<T>(request: Promise<ProductSuccessResponse<T>>) {
  return request.then((response) => response.data);
}

export function getProductError(error: unknown) {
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
    !PRODUCT_ERROR_CODES.includes(body.error.code as ProductErrorCode) ||
    typeof body.error.message !== "string"
  ) return null;
  return body.error as ProductErrorResponse["error"];
}

export function getProducts(
  params: ProductQueryParams,
  token: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return productData(apiRequest<ProductSuccessResponse<ProductsResponse>>(`/products?${query.toString()}`, {
    token,
    signal,
  }));
}
export function getProduct(id: string, token: string, signal?: AbortSignal) {
  return productData(apiRequest<ProductSuccessResponse<Product>>(`/products/${encodeURIComponent(id)}`, { token, signal }));
}
export function getProductStats(token: string, signal?: AbortSignal) {
  return productData(apiRequest<ProductSuccessResponse<ProductStats>>("/products/stats", { token, signal }));
}
export function createProduct(payload: CreateProductPayload, token: string) {
  return productData(apiRequest<ProductSuccessResponse<Product>>("/products", { method: "POST", body: payload, token }));
}
export function updateProduct(id: string, payload: UpdateProductPayload, token: string) {
  return productData(apiRequest<ProductSuccessResponse<Product>>(`/products/${encodeURIComponent(id)}`, { method: "PATCH", body: payload, token }));
}
export function uploadProductImages(productId: string, files: File[], token: string) {
  const body = new FormData();
  body.append("productId", productId);
  files.forEach((file) => body.append("images", file));
  return productData(apiRequest<ProductSuccessResponse<{ images: UploadedImage[] }>>("/products/images", { method: "POST", body, token }));
}
export function deleteProductImage(path: string, token: string) {
  return productData(apiRequest<ProductSuccessResponse<{ message: string; path: string }>>("/products/images", { method: "DELETE", body: { path }, token }));
}
export function deleteProduct(id: string, token: string) {
  return productData(apiRequest<ProductSuccessResponse<Product>>(`/products/${encodeURIComponent(id)}`, { method: "DELETE", token }));
}
