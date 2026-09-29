import { ApiError, apiRequest } from "./client";

export type BlogStatus = "draft" | "published";

export interface BlogImage {
  url: string;
  altText: string;
}

export interface BlogComment {
  name: string;
  number: string;
  comment: string;
}

export interface BlogSEO {
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
}

export interface Blog {
  _id: string;
  blogId: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  coverImage: BlogImage;
  author: string;
  tags: string[];
  status: BlogStatus;
  likes: number;
  comments: BlogComment[];
  seo: BlogSEO;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBlogPayload {
  title: string;
  slug?: string;
  excerpt: string;
  content: string;
  coverImage: BlogImage;
  author: string;
  tags?: string[];
  status?: BlogStatus;
  seo: BlogSEO;
  publishedAt?: string;
}

export type UpdateBlogPayload = Partial<CreateBlogPayload>;

export interface BlogListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: BlogStatus;
  sort?: "asc" | "desc";
}

export interface BlogListResponse {
  blogs: Blog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export type BlogRequestError =
  | "unauthorized"
  | "not-found"
  | "conflict"
  | "validation"
  | "unknown";

export function getBlogRequestError(error: unknown): BlogRequestError {
  if (!(error instanceof ApiError)) return "unknown";
  if (error.status === 401) return "unauthorized";
  if (error.status === 404) return "not-found";
  if (error.status === 409) return "conflict";
  if (error.status === 400) return "validation";
  return "unknown";
}

function querySuffix(params: BlogListQuery) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") query.set(key, String(value));
  });
  return query.size ? `?${query.toString()}` : "";
}

export function getBlogs(
  params: BlogListQuery,
  token: string,
  signal?: AbortSignal,
) {
  return apiRequest<BlogListResponse>(`/blogs${querySuffix(params)}`, {
    token,
    signal,
  });
}

export function getBlog(id: string, token: string, signal?: AbortSignal) {
  return apiRequest<Blog>(`/blogs/${encodeURIComponent(id)}`, {
    token,
    signal,
  });
}

export function createBlog(payload: CreateBlogPayload, token: string) {
  return apiRequest<Blog>("/blogs", {
    method: "POST",
    body: payload,
    token,
  });
}

export function updateBlog(
  id: string,
  payload: UpdateBlogPayload,
  token: string,
) {
  return apiRequest<Blog>(`/blogs/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: payload,
    token,
  });
}

export function deleteBlog(id: string, token: string) {
  return apiRequest<Blog>(`/blogs/${encodeURIComponent(id)}`, {
    method: "DELETE",
    token,
  });
}
