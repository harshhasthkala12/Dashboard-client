import { apiRequest } from "./client";

export type CategorySeo = {
  title?: string;
  description?: string;
  keywords: string[];
};

export type Category = {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  image: { url: string } | null;
  seo: CategorySeo;
  parent: string | null;
  ancestors: string[];
  level: number;
  isActive: boolean;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export type CategoryPayload = {
  name: string;
  slug: string;
  description?: string;
  seo: CategorySeo;
  parent: string | null;
  ancestors: string[];
  level: number;
  isActive: boolean;
};

export type CategoryCountResponse = { count: number };

export function getCategories(token: string, signal?: AbortSignal) {
  return apiRequest<Category[]>("/categories", { token, signal });
}

export function getCategory(id: string, token: string, signal?: AbortSignal) {
  return apiRequest<Category>(`/categories/${encodeURIComponent(id)}`, {
    token,
    signal,
  });
}

export function getCategoryCount(token: string, signal?: AbortSignal) {
  return apiRequest<CategoryCountResponse>("/categories/count", {
    token,
    signal,
  });
}

export function createCategory(payload: CategoryPayload, token: string) {
  return apiRequest<Category>("/categories", {
    method: "POST",
    body: payload,
    token,
  });
}

export function updateCategory(
  id: string,
  payload: CategoryPayload,
  token: string,
) {
  return apiRequest<Category>(`/categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
    token,
  });
}

export function deleteCategory(id: string, token: string) {
  return apiRequest<Category>(`/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
    token,
  });
}
