import { apiRequest } from "./client";

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  seo: {
    title?: string;
    description?: string;
    keywords: string[];
  };
  parent: string | null;
  children: string[];
  level: number;
  image: { url: string } | null;
  productCount: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ParentCategory {
  _id: string;
  name: string;
  level: number;
  children: {
    _id: string;
    name: string;
  }[];
}

export type CategoryPayload = {
  name: string;
  slug: string;
  description?: string;
  seo: {
    title?: string;
    description?: string;
    keywords: string[];
  };
  parent: string | null;
  children: string[];
  level: number;
  isActive: boolean;
};

export type CategoryCountResponse = { count: number };

export function getCategories(token: string, signal?: AbortSignal) {
  return apiRequest<Category[]>("/categories", { token, signal });
}

export function getParentCategories(token: string, signal?: AbortSignal) {
  return apiRequest<ParentCategory[]>("/categories/parents", {
    token,
    signal,
  });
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

export function uploadCategoryImage(id: string, file: File, token: string) {
  const formData = new FormData();
  formData.append("image", file);

  return apiRequest<Category>(
    `/categories/image/${encodeURIComponent(id)}`,
    {
      method: "POST",
      body: formData,
      token,
    },
  );
}

export function deleteCategory(id: string, token: string) {
  return apiRequest<Category>(`/categories/${encodeURIComponent(id)}`, {
    method: "DELETE",
    token,
  });
}
