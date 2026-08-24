"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { getCategories, type Category } from "@/lib/api/categories";
import {
  deleteProduct,
  getProductError,
  getProducts,
  type Product,
  type ProductQueryParams,
  type ProductsResponse,
  type ProductStatus,
} from "@/lib/api/products";
import { clearStoredAuth } from "@/lib/auth/storage";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";

const DEFAULT_QUERY: Required<
  Pick<ProductQueryParams, "page" | "limit" | "sortBy" | "sortOrder">
> = { page: 1, limit: 20, sortBy: "createdAt", sortOrder: "desc" };
type FilterForm = {
  search: string;
  category: string;
  status: "" | ProductStatus;
  availability: "" | "true" | "false";
  featured: "" | "true" | "false";
  minPrice: string;
  maxPrice: string;
  sortBy: "createdAt" | "pricing" | "name";
  sortOrder: "asc" | "desc";
};
const fieldClass =
  "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

function positiveInteger(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseUrlQuery(searchParams: URLSearchParams): ProductQueryParams {
  const status = searchParams.get("status");
  const sortBy = searchParams.get("sortBy");
  const sortOrder = searchParams.get("sortOrder");
  const availability = searchParams.get("isAvailable");
  const featured = searchParams.get("isFeatured");
  const minPrice = searchParams.get("minPrice");
  const maxPrice = searchParams.get("maxPrice");
  return {
    page: positiveInteger(searchParams.get("page"), 1),
    limit: Math.min(100, positiveInteger(searchParams.get("limit"), 20)),
    ...(searchParams.get("search") ? { search: searchParams.get("search")! } : {}),
    ...(searchParams.get("category") ? { category: searchParams.get("category")! } : {}),
    ...(["draft", "active", "inactive", "archived"].includes(status ?? "") ? { status: status as ProductStatus } : {}),
    ...(availability === "true" || availability === "false" ? { isAvailable: availability === "true" } : {}),
    ...(featured === "true" || featured === "false" ? { isFeatured: featured === "true" } : {}),
    ...(minPrice !== null && minPrice !== "" && Number(minPrice) >= 0 ? { minPrice: Number(minPrice) } : {}),
    ...(maxPrice !== null && maxPrice !== "" && Number(maxPrice) >= 0 ? { maxPrice: Number(maxPrice) } : {}),
    sortBy: ["createdAt", "pricing", "name"].includes(sortBy ?? "") ? sortBy as ProductQueryParams["sortBy"] : "createdAt",
    sortOrder: sortOrder === "asc" ? "asc" : "desc",
  };
}

function formFromQuery(query: ProductQueryParams): FilterForm {
  return {
    search: query.search ?? "",
    category: query.category ?? "",
    status: query.status ?? "",
    availability: query.isAvailable === undefined ? "" : String(query.isAvailable) as "true" | "false",
    featured: query.isFeatured === undefined ? "" : String(query.isFeatured) as "true" | "false",
    minPrice: query.minPrice === undefined ? "" : String(query.minPrice),
    maxPrice: query.maxPrice === undefined ? "" : String(query.maxPrice),
    sortBy: query.sortBy ?? "createdAt",
    sortOrder: query.sortOrder ?? "desc",
  };
}

function queryString(query: ProductQueryParams) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  return params.toString();
}

export function ProductsList() {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();
  const query = parseUrlQuery(new URLSearchParams(serialized));
  return <ProductsListContent key={serialized} query={query} />;
}

function ProductsListContent({ query }: { query: ProductQueryParams }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const [draft, setDraft] = useState(() => formFromQuery(query));
  const [data, setData] = useState<ProductsResponse | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getCategories(token, controller.signal)
      .then((items) => {
        setCategories(items);
        setCategoriesLoading(false);
      })
      .catch((requestError: unknown) => {
        if (!(requestError instanceof DOMException && requestError.name === "AbortError")) {
          setCategoriesError(true);
          setCategoriesLoading(false);
        }
      });
    return () => controller.abort();
  }, [token]);

  const loadProducts = useCallback((signal?: AbortSignal) => {
    if (!token) return;
    setLoading(true);
    setError(false);
    getProducts({ ...DEFAULT_QUERY, ...query }, token, signal)
      .then(setData)
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (getProductError(requestError)?.code === "UNAUTHORIZED") {
          clearStoredAuth();
          dispatch(clearCredentials());
          router.replace("/login");
          return;
        }
        setError(true);
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, [dispatch, query, router, token]);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) loadProducts(controller.signal);
    });
    return () => controller.abort();
  }, [loadProducts, reloadCount]);

  function navigate(next: ProductQueryParams) {
    router.push(`/products?${queryString(next)}`);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.minPrice !== "" && draft.maxPrice !== "" && Number(draft.minPrice) > Number(draft.maxPrice)) {
      setValidationError("Minimum price cannot exceed maximum price.");
      return;
    }
    setValidationError(null);
    navigate({
      ...DEFAULT_QUERY,
      ...(draft.search.trim() ? { search: draft.search.trim() } : {}),
      ...(draft.category ? { category: draft.category } : {}),
      ...(draft.status ? { status: draft.status } : {}),
      ...(draft.availability !== "" ? { isAvailable: draft.availability === "true" } : {}),
      ...(draft.featured !== "" ? { isFeatured: draft.featured === "true" } : {}),
      ...(draft.minPrice !== "" ? { minPrice: Number(draft.minPrice) } : {}),
      ...(draft.maxPrice !== "" ? { maxPrice: Number(draft.maxPrice) } : {}),
      sortBy: draft.sortBy,
      sortOrder: draft.sortOrder,
    });
  }

  function clearFilters() {
    router.push(`/products?${queryString(DEFAULT_QUERY)}`);
  }

  async function confirmDelete() {
    if (!token || !pendingDelete) return;
    setDeleting(true);
    setMessage(null);
    try {
      await deleteProduct(pendingDelete._id, token);
      setPendingDelete(null);
      setMessage("Product deleted successfully.");
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      const productError = getProductError(requestError);
      if (productError?.code === "UNAUTHORIZED") {
        clearStoredAuth();
        dispatch(clearCredentials());
        router.replace("/login");
      } else if (productError?.code === "PRODUCT_NOT_FOUND") {
        setMessage("Product was not found.");
      } else if (productError?.code === "PRODUCT_CONFLICT") {
        setMessage("The product could not be deleted because it conflicts with existing data.");
      } else if (productError?.code === "VALIDATION_ERROR") {
        setMessage(productError.message);
      } else {
        setMessage("Unable to delete product.");
      }
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Boolean(query.search || query.category || query.status || query.isAvailable !== undefined || query.isFeatured !== undefined || query.minPrice !== undefined || query.maxPrice !== undefined || query.sortBy !== "createdAt" || query.sortOrder !== "desc");
  const categoryNames = new Map(categories.map((category) => [category._id, category.name]));

  return (
    <>
      <form onSubmit={applyFilters} className="mb-5 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row"><input aria-label="Search products" placeholder="Search products..." maxLength={200} className={`${fieldClass} flex-1`} value={draft.search} onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))} /><Button type="submit" disabled={loading}>Search</Button></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-medium">Category<select className={`${fieldClass} mt-1.5`} disabled={categoriesLoading || categoriesError} value={draft.category} onChange={(event) => setDraft((value) => ({ ...value, category: event.target.value }))}><option value="">{categoriesLoading ? "Loading categories..." : categoriesError ? "Unable to load categories" : "All Categories"}</option>{categories.map((category) => <option key={category._id} value={category._id}>{category.name}</option>)}</select></label>
          <label className="text-sm font-medium">Status<select className={`${fieldClass} mt-1.5`} value={draft.status} onChange={(event) => setDraft((value) => ({ ...value, status: event.target.value as FilterForm["status"] }))}><option value="">All Status</option>{["draft", "active", "inactive", "archived"].map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></label>
          <label className="text-sm font-medium">Availability<select className={`${fieldClass} mt-1.5`} value={draft.availability} onChange={(event) => setDraft((value) => ({ ...value, availability: event.target.value as FilterForm["availability"] }))}><option value="">All</option><option value="true">Available</option><option value="false">Unavailable</option></select></label>
          <label className="text-sm font-medium">Featured<select className={`${fieldClass} mt-1.5`} value={draft.featured} onChange={(event) => setDraft((value) => ({ ...value, featured: event.target.value as FilterForm["featured"] }))}><option value="">All</option><option value="true">Featured</option><option value="false">Not Featured</option></select></label>
          <label className="text-sm font-medium">Min Price<input type="number" min="0" step="any" className={`${fieldClass} mt-1.5`} value={draft.minPrice} onChange={(event) => setDraft((value) => ({ ...value, minPrice: event.target.value }))} /></label>
          <label className="text-sm font-medium">Max Price<input type="number" min="0" step="any" className={`${fieldClass} mt-1.5`} value={draft.maxPrice} onChange={(event) => setDraft((value) => ({ ...value, maxPrice: event.target.value }))} /></label>
          <label className="text-sm font-medium">Sort By<select className={`${fieldClass} mt-1.5`} value={draft.sortBy} onChange={(event) => setDraft((value) => ({ ...value, sortBy: event.target.value as FilterForm["sortBy"] }))}><option value="createdAt">Created Date</option><option value="pricing">Price</option><option value="name">Name</option></select></label>
          <label className="text-sm font-medium">Sort Order<select className={`${fieldClass} mt-1.5`} value={draft.sortOrder} onChange={(event) => setDraft((value) => ({ ...value, sortOrder: event.target.value as FilterForm["sortOrder"] }))}><option value="desc">Descending</option><option value="asc">Ascending</option></select></label>
        </div>
        {validationError && <p role="alert" className="mt-3 text-sm text-danger">{validationError}</p>}
        <div className="mt-4 flex flex-wrap gap-3"><Button type="submit" disabled={loading}>Apply Filters</Button><Button type="button" variant="secondary" disabled={loading} onClick={clearFilters}>Clear Filters</Button></div>
      </form>

      {message && <p role="status" className={`mb-4 rounded-md border p-3 text-sm ${message.startsWith("Product deleted") ? "border-green-200 bg-green-50 text-success" : "border-red-200 bg-red-50 text-danger"}`}>{message}</p>}
      {error && data && <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">Unable to refresh products. <button type="button" className="font-medium underline" onClick={() => setReloadCount((count) => count + 1)}>Retry</button></div>}
      {error && !data ? <div className="rounded-lg border border-border bg-surface p-8 text-center"><p className="text-sm font-medium">Unable to load products.</p><Button className="mt-4" variant="secondary" onClick={() => setReloadCount((count) => count + 1)}>Retry</Button></div> : loading && !data ? <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">Loading products...</div> : data?.products.length ? <ProductResults products={data.products} categoryNames={categoryNames} loading={loading} onDelete={setPendingDelete} /> : !error ? <div className="rounded-lg border border-border bg-surface p-10 text-center"><p className="font-medium">{hasFilters ? "No products match your current filters." : "No products found."}</p>{hasFilters ? <Button variant="secondary" className="mt-4" onClick={clearFilters}>Clear Filters</Button> : <Link href="/products/new" className="mt-4 inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-white">Add Product</Link>}</div> : null}

      {data && data.pagination.total > 0 && <ProductPagination pagination={data.pagination} loading={loading} onPage={(page) => navigate({ ...query, page })} />}
      {pendingDelete && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setPendingDelete(null); }}><div role="dialog" aria-modal="true" aria-labelledby="delete-title" className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl"><h2 id="delete-title" className="text-lg font-semibold">Delete product?</h2><p className="mt-2 text-sm text-muted">Are you sure you want to delete &quot;{pendingDelete.name}&quot;?</p><div className="mt-6 flex justify-end gap-3"><Button variant="secondary" disabled={deleting} onClick={() => setPendingDelete(null)}>Cancel</Button><Button disabled={deleting} onClick={confirmDelete}>{deleting ? "Deleting..." : "Delete"}</Button></div></div></div>}
    </>
  );
}

function ProductThumbnail({ product, size = 48 }: { product: Product; size?: number }) {
  const image = product.images.reduce<Product["images"][number] | undefined>(
    (first, candidate) => !first || candidate.position < first.position ? candidate : first,
    undefined,
  );
  return image ? <Image unoptimized src={image.url} alt={image.altText || product.name} width={size} height={size} className="size-12 rounded-md border border-border object-cover" /> : <div className="flex size-12 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">No image</div>;
}
function StatusBadge({ status }: { status: ProductStatus }) {
  const styles = status === "active" ? "bg-green-50 text-success" : status === "draft" ? "bg-amber-50 text-warning" : status === "archived" ? "bg-gray-200 text-muted" : "bg-gray-100 text-muted";
  return <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${styles}`}>{status}</span>;
}
function formatPrice(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}

function ProductResults({ products, categoryNames, loading, onDelete }: { products: Product[]; categoryNames: Map<string, string>; loading: boolean; onDelete: (product: Product) => void }) {
  return <><div className={`grid gap-3 md:hidden ${loading ? "opacity-60" : ""}`}>{products.map((product) => <article key={product._id} className="rounded-lg border border-border bg-surface p-4"><div className="flex gap-3"><ProductThumbnail product={product} /><div className="min-w-0 flex-1"><p className="truncate font-medium">{product.name}</p>{product.productId && <p className="text-xs text-muted">{product.productId}</p>}<p className="mt-1 text-sm text-muted">{categoryNames.get(product.category) ?? "Unknown category"}</p></div><StatusBadge status={product.status} /></div><div className="mt-4 flex items-center justify-between"><div><p className="font-semibold">{formatPrice(product.pricing)}</p><p className="text-xs text-muted">{product.isAvailable ? "Available" : "Unavailable"}{product.isFeatured ? " · Featured" : ""}</p></div><div className="flex gap-3 text-sm"><Link href={`/products/${product._id}/edit`} className="font-medium text-primary hover:underline">Edit</Link><button type="button" className="font-medium text-danger hover:underline" onClick={() => onDelete(product)}>Delete</button></div></div></article>)}</div><div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block"><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted"><tr>{["Image", "Product", "Category", "Price", "Status", "Availability", "Featured", "Actions"].map((heading) => <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}</tr></thead><tbody className={loading ? "opacity-60" : ""}>{products.map((product) => <tr key={product._id} className="border-b border-border last:border-0"><td className="px-4 py-3"><ProductThumbnail product={product} /></td><td className="px-4 py-3"><p className="max-w-56 truncate font-medium">{product.name}</p>{product.productId && <p className="mt-1 text-xs text-muted">{product.productId}</p>}</td><td className="px-4 py-3 text-muted">{categoryNames.get(product.category) ?? "Unknown category"}</td><td className="px-4 py-3 font-medium">{formatPrice(product.pricing)}</td><td className="px-4 py-3"><StatusBadge status={product.status} /></td><td className="px-4 py-3">{product.isAvailable ? "Available" : "Unavailable"}</td><td className="px-4 py-3">{product.isFeatured ? "Yes" : "—"}</td><td className="px-4 py-3"><div className="flex gap-3"><Link href={`/products/${product._id}/edit`} className="font-medium text-primary hover:underline">Edit</Link><button type="button" className="font-medium text-danger hover:underline" onClick={() => onDelete(product)}>Delete</button></div></td></tr>)}</tbody></table></div></>;
}

function ProductPagination({ pagination, loading, onPage }: { pagination: ProductsResponse["pagination"]; loading: boolean; onPage: (page: number) => void }) {
  const start = (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.page * pagination.limit, pagination.total);
  const first = Math.max(1, pagination.page - 2);
  const last = Math.min(pagination.totalPages, first + 4);
  const pages = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  return <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted">Showing {start}–{end} of {pagination.total} products</p><div className="flex flex-wrap items-center gap-2"><Button variant="secondary" disabled={loading || pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>Previous</Button>{pages.map((page) => <button key={page} type="button" disabled={loading} aria-current={page === pagination.page ? "page" : undefined} className={`size-10 rounded-md border text-sm font-medium ${page === pagination.page ? "border-primary bg-primary text-white" : "border-border bg-surface hover:bg-background"}`} onClick={() => onPage(page)}>{page}</button>)}<Button variant="secondary" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>Next</Button></div></div>;
}
