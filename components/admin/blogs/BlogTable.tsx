"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  deleteBlog,
  getBlogRequestError,
  getBlogs,
  type Blog,
  type BlogListQuery,
  type BlogListResponse,
  type BlogStatus,
} from "@/lib/api/blogs";
import { clearStoredAuth } from "@/lib/auth/storage";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";
import { BlogStatusBadge } from "./BlogStatusBadge";
import { DeleteBlogDialog } from "./DeleteBlogDialog";

const DEFAULT_QUERY: Required<Pick<BlogListQuery, "page" | "limit" | "sort">> = {
  page: 1,
  limit: 20,
  sort: "desc",
};
const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

function positiveInteger(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseUrlQuery(searchParams: URLSearchParams): BlogListQuery {
  const status = searchParams.get("status");
  const sort = searchParams.get("sort");
  return {
    page: positiveInteger(searchParams.get("page"), DEFAULT_QUERY.page),
    limit: Math.min(100, positiveInteger(searchParams.get("limit"), DEFAULT_QUERY.limit)),
    ...(searchParams.get("search") ? { search: searchParams.get("search")! } : {}),
    ...(status === "draft" || status === "published" ? { status } : {}),
    sort: sort === "asc" ? "asc" : "desc",
  };
}

function queryString(query: BlogListQuery) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  return params.toString();
}

export function BlogTable() {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();
  return <BlogTableContent key={serialized} query={parseUrlQuery(new URLSearchParams(serialized))} />;
}

function BlogTableContent({ query }: { query: BlogListQuery }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const [search, setSearch] = useState(query.search ?? "");
  const [data, setData] = useState<BlogListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<Blog | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const signOut = useCallback(() => {
    clearStoredAuth();
    dispatch(clearCredentials());
    router.replace("/login");
  }, [dispatch, router]);

  const navigate = useCallback((next: BlogListQuery) => {
    router.push(`/admin/blogs?${queryString(next)}`);
  }, [router]);

  useEffect(() => {
    const successMessage = sessionStorage.getItem("blog-success-message");
    if (successMessage) {
      sessionStorage.removeItem("blog-success-message");
      queueMicrotask(() => setMessage(successMessage));
    }
  }, []);

  useEffect(() => {
    if (search === (query.search ?? "")) return;
    const timer = window.setTimeout(() => {
      navigate({
        ...query,
        page: 1,
        ...(search.trim() ? { search: search.trim() } : { search: undefined }),
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [navigate, query, search]);

  const loadBlogs = useCallback((signal?: AbortSignal) => {
    if (!token) return;
    setLoading(true);
    setError(false);
    getBlogs({ ...DEFAULT_QUERY, ...query }, token, signal)
      .then(setData)
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (getBlogRequestError(requestError) === "unauthorized") {
          signOut();
          return;
        }
        setError(true);
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, [query, signOut, token]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) loadBlogs(controller.signal);
    });
    return () => controller.abort();
  }, [loadBlogs, reloadCount]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({
      ...query,
      page: 1,
      ...(search.trim() ? { search: search.trim() } : { search: undefined }),
    });
  }

  async function confirmDelete() {
    if (!token || !pendingDelete) return;
    setDeleting(true);
    setMessage(null);
    try {
      await deleteBlog(pendingDelete._id, token);
      setPendingDelete(null);
      setMessage("Blog deleted successfully.");
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      const kind = getBlogRequestError(requestError);
      if (kind === "unauthorized") signOut();
      else if (kind === "not-found") setMessage("Blog was not found.");
      else setMessage("Unable to delete blog. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Boolean(query.search || query.status);

  return (
    <>
      <div className="mb-5 rounded-lg border border-border bg-surface p-4">
        <form onSubmit={submitSearch} className="flex flex-col gap-3 sm:flex-row">
          <input
            aria-label="Search blogs"
            placeholder="Search title, excerpt, or tags..."
            maxLength={200}
            className={`${fieldClass} flex-1`}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <Button type="submit" disabled={loading}>Search</Button>
        </form>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">
            Status
            <select
              className={`${fieldClass} mt-1.5`}
              value={query.status ?? ""}
              onChange={(event) => navigate({
                ...query,
                page: 1,
                status: event.target.value ? event.target.value as BlogStatus : undefined,
              })}
            >
              <option value="">All</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>
          <label className="text-sm font-medium">
            Sort
            <select
              className={`${fieldClass} mt-1.5`}
              value={query.sort ?? "desc"}
              onChange={(event) => navigate({
                ...query,
                page: 1,
                sort: event.target.value as "asc" | "desc",
              })}
            >
              <option value="desc">Newest</option>
              <option value="asc">Oldest</option>
            </select>
          </label>
        </div>
        {hasFilters && (
          <Button
            type="button"
            variant="secondary"
            className="mt-4"
            disabled={loading}
            onClick={() => router.push(`/admin/blogs?${queryString(DEFAULT_QUERY)}`)}
          >
            Clear Filters
          </Button>
        )}
      </div>

      {message && (
        <p role="status" className={`mb-4 rounded-md border p-3 text-sm ${message.endsWith("successfully.") ? "border-green-200 bg-green-50 text-success" : "border-red-200 bg-red-50 text-danger"}`}>
          {message}
        </p>
      )}
      {error && data && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">
          Unable to refresh blogs. <button type="button" className="font-medium underline" onClick={() => setReloadCount((count) => count + 1)}>Retry</button>
        </div>
      )}

      {error && !data ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center">
          <p className="text-sm font-medium">Unable to load blogs.</p>
          <Button className="mt-4" variant="secondary" onClick={() => setReloadCount((count) => count + 1)}>Retry</Button>
        </div>
      ) : loading && !data ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">Loading blogs...</div>
      ) : data?.blogs.length ? (
        <BlogResults blogs={data.blogs} loading={loading} onDelete={setPendingDelete} />
      ) : !error ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center">
          <p className="font-medium">{hasFilters ? "No blogs found" : "No blogs yet"}</p>
          <p className="mt-1 text-sm text-muted">
            {hasFilters ? "Try changing your search or filters." : "Create your first blog article to start building your content library."}
          </p>
          {hasFilters ? (
            <Button variant="secondary" className="mt-4" onClick={() => router.push(`/admin/blogs?${queryString(DEFAULT_QUERY)}`)}>Clear Filters</Button>
          ) : (
            <Link href="/admin/blogs/new" className="mt-4 inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">Create Blog</Link>
          )}
        </div>
      ) : null}

      {data && data.pagination.total > 0 && (
        <BlogPagination
          pagination={data.pagination}
          loading={loading}
          onPage={(page) => navigate({ ...query, page })}
        />
      )}

      {pendingDelete && (
        <DeleteBlogDialog
          title={pendingDelete.title}
          deleting={deleting}
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDelete}
        />
      )}
    </>
  );
}

function BlogCover({ blog }: { blog: Blog }) {
  return blog.coverImage?.url ? (
    <Image
      unoptimized
      src={blog.coverImage.url}
      alt={blog.coverImage.altText || blog.title}
      width={64}
      height={48}
      className="h-12 w-16 rounded-md border border-border object-cover"
    />
  ) : (
    <div className="flex h-12 w-16 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">No image</div>
  );
}

function formatDate(value?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function BlogResults({ blogs, loading, onDelete }: { blogs: Blog[]; loading: boolean; onDelete: (blog: Blog) => void }) {
  return (
    <>
      <div className={`grid gap-3 md:hidden ${loading ? "opacity-60" : ""}`}>
        {blogs.map((blog) => (
          <article key={blog._id} className="rounded-lg border border-border bg-surface p-4">
            <div className="flex gap-3">
              <BlogCover blog={blog} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 font-medium">{blog.title}</p>
                <p className="truncate text-xs text-muted">{blog.slug}</p>
              </div>
              <BlogStatusBadge status={blog.status} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-xs text-muted">Author</dt><dd className="mt-0.5 font-medium">{blog.author}</dd></div>
              <div><dt className="text-xs text-muted">Likes</dt><dd className="mt-0.5 font-medium">{blog.likes}</dd></div>
              <div><dt className="text-xs text-muted">Published</dt><dd className="mt-0.5">{blog.status === "published" ? formatDate(blog.publishedAt) ?? "Not set" : "Not published"}</dd></div>
              <div><dt className="text-xs text-muted">Updated</dt><dd className="mt-0.5">{formatDate(blog.updatedAt) ?? "—"}</dd></div>
            </dl>
            <div className="mt-4 flex gap-4 border-t border-border pt-3 text-sm">
              <Link href={`/admin/blogs/${blog._id}`} className="font-medium text-primary hover:underline">Edit</Link>
              <button type="button" className="font-medium text-danger hover:underline" onClick={() => onDelete(blog)}>Delete</button>
            </div>
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
        <table className="w-full min-w-[1100px] text-left text-sm">
          <thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted">
            <tr>{["Cover", "Title", "Author", "Status", "Likes", "Published", "Updated", "Actions"].map((heading) => <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}</tr>
          </thead>
          <tbody className={loading ? "opacity-60" : ""}>
            {blogs.map((blog) => (
              <tr key={blog._id} className="border-b border-border last:border-0">
                <td className="px-4 py-3"><BlogCover blog={blog} /></td>
                <td className="px-4 py-3"><p className="max-w-64 truncate font-medium">{blog.title}</p><p className="mt-1 max-w-64 truncate text-xs text-muted">{blog.slug}</p></td>
                <td className="px-4 py-3">{blog.author}</td>
                <td className="px-4 py-3"><BlogStatusBadge status={blog.status} /></td>
                <td className="px-4 py-3 font-medium">{blog.likes}</td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">{blog.status === "published" ? formatDate(blog.publishedAt) ?? "Not set" : "Not published"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(blog.updatedAt) ?? "—"}</td>
                <td className="px-4 py-3"><div className="flex gap-3"><Link href={`/admin/blogs/${blog._id}`} className="font-medium text-primary hover:underline">Edit</Link><button type="button" className="font-medium text-danger hover:underline" onClick={() => onDelete(blog)}>Delete</button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function BlogPagination({ pagination, loading, onPage }: { pagination: BlogListResponse["pagination"]; loading: boolean; onPage: (page: number) => void }) {
  const start = (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.page * pagination.limit, pagination.total);
  const first = Math.max(1, Math.min(pagination.page - 2, pagination.totalPages - 4));
  const last = Math.min(pagination.totalPages, first + 4);
  const pages = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  return (
    <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted">Showing {start}–{end} of {pagination.total} blogs</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" disabled={loading || pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>Previous</Button>
        {pages.map((page) => <button key={page} type="button" disabled={loading} aria-current={page === pagination.page ? "page" : undefined} className={`size-10 rounded-md border text-sm font-medium ${page === pagination.page ? "border-primary bg-primary text-white" : "border-border bg-surface hover:bg-background"}`} onClick={() => onPage(page)}>{page}</button>)}
        <Button variant="secondary" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>Next</Button>
      </div>
    </div>
  );
}
