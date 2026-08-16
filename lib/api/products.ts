import { apiRequest } from "./client";

export type ProductStatus = "draft" | "active" | "inactive" | "archived";
export type ProductImage = { url: string; altText?: string; position: number };
export type ProductVariant = {
  sku: string;
  name: string;
  attributes: Record<string, string>;
  price?: number;
  compareAtPrice?: number;
  imageUrl?: string;
  isActive: boolean;
};
export type ProductAttribute = { name: string; values: string[] };
export type ProductSpecifications = {
  text: boolean;
  images: boolean;
  spotify_link: boolean;
};
export type ProductSeo = {
  title?: string;
  description?: string;
  keywords: string[];
  canonicalUrl?: string;
};
export type Product = {
  _id: string;
  productId?: string;
  name: string;
  slug: string;
  shortDescription?: string;
  longDescription?: string;
  category: string;
  images?: ProductImage[];
  variants?: ProductVariant[];
  attributes?: ProductAttribute[];
  specifications?: ProductSpecifications | unknown[];
  pricing: number;
  seo?: ProductSeo;
  status: ProductStatus;
  tags?: string[];
  ratings?: { average: number; distribution: Record<string, number> };
  reviewCount?: number;
  isAvailable: boolean;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
};
type ProductWriteFields = {
  name: string;
  slug: string;
  shortDescription?: string;
  longDescription?: string;
  category: string;
  images: ProductImage[];
  variants: ProductVariant[];
  attributes: ProductAttribute[];
  specifications: ProductSpecifications;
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

export function getProducts(
  params: ProductQueryParams,
  token: string,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return apiRequest<ProductsResponse>(`/products?${query.toString()}`, {
    token,
    signal,
  });
}
export function getProduct(id: string, token: string, signal?: AbortSignal) {
  return apiRequest<Product>(`/products/${encodeURIComponent(id)}`, { token, signal });
}
export function getProductStats(token: string, signal?: AbortSignal) {
  return apiRequest<ProductStats>("/products/stats", { token, signal });
}
export function createProduct(payload: CreateProductPayload, token: string) {
  return apiRequest<Product>("/products", { method: "POST", body: payload, token });
}
export function updateProduct(id: string, payload: UpdateProductPayload, token: string) {
  return apiRequest<Product>(`/products/${encodeURIComponent(id)}`, { method: "PATCH", body: payload, token });
}
export function uploadProductImages(productId: string, files: File[], token: string) {
  const body = new FormData();
  body.append("productId", productId);
  files.forEach((file) => body.append("images", file));
  return apiRequest<{ images: UploadedImage[] }>("/products/images", { method: "POST", body, token });
}
export function deleteProductImage(path: string, token: string) {
  return apiRequest<{ message: string; path: string }>("/products/images", { method: "DELETE", body: { path }, token });
}
export function deleteProduct(id: string, token: string) {
  return apiRequest<Product>(`/products/${encodeURIComponent(id)}`, { method: "DELETE", token });
}
