"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  deleteHamper,
  getHamperError,
  getHampers,
  type HamperQueryParams,
  type HampersResponse,
  type HamperStatus,
  type HamperSummaryRecord,
} from "@/lib/api/hampers";
import { clearStoredAuth } from "@/lib/auth/storage";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";

const DEFAULT_QUERY: Required<Pick<HamperQueryParams, "page" | "limit" | "sortBy" | "sortOrder">> = {
  page: 1,
  limit: 20,
  sortBy: "createdAt",
  sortOrder: "desc",
};
const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

type FilterForm = {
  search: string;
  status: "" | HamperStatus;
  featured: "" | "true" | "false";
};

function positiveInteger(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function parseUrlQuery(searchParams: URLSearchParams): HamperQueryParams {
  const status = searchParams.get("status");
  const featured = searchParams.get("isFeatured");
  return {
    page: positiveInteger(searchParams.get("page"), 1),
    limit: Math.min(100, positiveInteger(searchParams.get("limit"), 20)),
    ...(searchParams.get("search") ? { search: searchParams.get("search")! } : {}),
    ...(["draft", "active", "inactive", "archived"].includes(status ?? "") ? { status: status as HamperStatus } : {}),
    ...(featured === "true" || featured === "false" ? { isFeatured: featured === "true" } : {}),
    sortBy: "createdAt",
    sortOrder: "desc",
  };
}

function queryString(query: HamperQueryParams) {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  return params.toString();
}

function formFromQuery(query: HamperQueryParams): FilterForm {
  return {
    search: query.search ?? "",
    status: query.status ?? "",
    featured: query.isFeatured === undefined ? "" : String(query.isFeatured) as "true" | "false",
  };
}

export function HamperListTable() {
  const searchParams = useSearchParams();
  const serialized = searchParams.toString();
  return <HamperListContent key={serialized} query={parseUrlQuery(new URLSearchParams(serialized))} />;
}

function HamperListContent({ query }: { query: HamperQueryParams }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const [draft, setDraft] = useState(() => formFromQuery(query));
  const [data, setData] = useState<HampersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<HamperSummaryRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const signOut = useCallback(() => {
    clearStoredAuth();
    dispatch(clearCredentials());
    router.replace("/login");
  }, [dispatch, router]);

  const loadHampers = useCallback((signal?: AbortSignal) => {
    if (!token) return;
    setLoading(true);
    setError(false);
    getHampers({ ...DEFAULT_QUERY, ...query }, token, signal)
      .then(setData)
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (getHamperError(requestError)?.code === "UNAUTHORIZED") {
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
      if (!controller.signal.aborted) loadHampers(controller.signal);
    });
    return () => controller.abort();
  }, [loadHampers, reloadCount]);

  function navigate(next: HamperQueryParams) {
    router.push(`/admin/hampers?${queryString(next)}`);
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate({
      ...DEFAULT_QUERY,
      ...(draft.search.trim() ? { search: draft.search.trim() } : {}),
      ...(draft.status ? { status: draft.status } : {}),
      ...(draft.featured !== "" ? { isFeatured: draft.featured === "true" } : {}),
    });
  }

  async function confirmDelete() {
    if (!token || !pendingDelete) return;
    setDeleting(true);
    setMessage(null);
    try {
      await deleteHamper(pendingDelete._id, token);
      setPendingDelete(null);
      setMessage("Hamper deleted successfully.");
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      const hamperError = getHamperError(requestError);
      if (hamperError?.code === "UNAUTHORIZED") signOut();
      else if (hamperError?.code === "HAMPER_NOT_FOUND") setMessage("Hamper was not found.");
      else if (hamperError?.code === "VALIDATION_ERROR") setMessage(hamperError.message);
      else setMessage("Unable to delete hamper.");
    } finally {
      setDeleting(false);
    }
  }

  const hasFilters = Boolean(query.search || query.status || query.isFeatured !== undefined);

  return (
    <>
      <form onSubmit={applyFilters} className="mb-5 rounded-lg border border-border bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <input aria-label="Search hampers" placeholder="Search hampers..." maxLength={200} className={`${fieldClass} flex-1`} value={draft.search} onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))} />
          <Button type="submit" disabled={loading}>Search</Button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-sm font-medium">Status
            <select className={`${fieldClass} mt-1.5`} value={draft.status} onChange={(event) => setDraft((value) => ({ ...value, status: event.target.value as FilterForm["status"] }))}>
              <option value="">All Statuses</option>
              {["draft", "active", "inactive", "archived"].map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium">Featured
            <select className={`${fieldClass} mt-1.5`} value={draft.featured} onChange={(event) => setDraft((value) => ({ ...value, featured: event.target.value as FilterForm["featured"] }))}>
              <option value="">All</option>
              <option value="true">Featured</option>
              <option value="false">Not Featured</option>
            </select>
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="submit" disabled={loading}>Apply Filters</Button>
          <Button type="button" variant="secondary" disabled={loading} onClick={() => router.push(`/admin/hampers?${queryString(DEFAULT_QUERY)}`)}>Clear Filters</Button>
        </div>
      </form>

      {message && <p role="status" className={`mb-4 rounded-md border p-3 text-sm ${message.startsWith("Hamper deleted") ? "border-green-200 bg-green-50 text-success" : "border-red-200 bg-red-50 text-danger"}`}>{message}</p>}
      {error && data && <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">Unable to refresh hampers. <button type="button" className="font-medium underline" onClick={() => setReloadCount((count) => count + 1)}>Retry</button></div>}
      {error && !data ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center"><p className="text-sm font-medium">Unable to load hampers.</p><Button className="mt-4" variant="secondary" onClick={() => setReloadCount((count) => count + 1)}>Retry</Button></div>
      ) : loading && !data ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">Loading hampers...</div>
      ) : data?.hampers.length ? (
        <HamperResults hampers={data.hampers} loading={loading} onDelete={setPendingDelete} />
      ) : !error ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center">
          <p className="font-medium">{hasFilters ? "No hampers match your current filters." : "No hampers found."}</p>
          {hasFilters ? <Button variant="secondary" className="mt-4" onClick={() => router.push(`/admin/hampers?${queryString(DEFAULT_QUERY)}`)}>Clear Filters</Button> : <Link href="/admin/hampers/create" className="mt-4 inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-white">Add Hamper</Link>}
        </div>
      ) : null}

      {data && data.pagination.total > 0 && <HamperPagination pagination={data.pagination} loading={loading} onPage={(page) => navigate({ ...query, page })} />}

      {pendingDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) setPendingDelete(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="delete-hamper-title" className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl">
            <h2 id="delete-hamper-title" className="text-lg font-semibold">Delete hamper?</h2>
            <p className="mt-2 text-sm text-muted">Are you sure you want to delete &quot;{pendingDelete.name}&quot;?</p>
            <div className="mt-6 flex justify-end gap-3"><Button variant="secondary" disabled={deleting} onClick={() => setPendingDelete(null)}>Cancel</Button><Button disabled={deleting} onClick={confirmDelete}>{deleting ? "Deleting..." : "Delete"}</Button></div>
          </div>
        </div>
      )}
    </>
  );
}

function HamperThumbnail({ hamper }: { hamper: HamperSummaryRecord }) {
  const image = [...hamper.images].sort((a, b) => a.position - b.position)[0];
  return image ? <Image unoptimized src={image.url} alt={image.altText || hamper.name} width={48} height={48} className="size-12 rounded-md border border-border object-cover" /> : <div className="flex size-12 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">No image</div>;
}

function StatusBadge({ status }: { status: HamperStatus }) {
  const styles = status === "active" ? "bg-green-50 text-success" : status === "draft" ? "bg-amber-50 text-warning" : status === "archived" ? "bg-gray-200 text-muted" : "bg-gray-100 text-muted";
  return <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${styles}`}>{status}</span>;
}

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function HamperResults({ hampers, loading, onDelete }: { hampers: HamperSummaryRecord[]; loading: boolean; onDelete: (hamper: HamperSummaryRecord) => void }) {
  return (
    <>
      <div className={`grid gap-3 md:hidden ${loading ? "opacity-60" : ""}`}>
        {hampers.map((hamper) => (
          <article key={hamper._id} className="rounded-lg border border-border bg-surface p-4">
            <div className="flex gap-3"><HamperThumbnail hamper={hamper} /><div className="min-w-0 flex-1"><p className="truncate font-medium">{hamper.name}</p><p className="text-xs text-muted">{hamper.hamperId}</p><p className="mt-1 text-xs text-muted">Updated {formatDate(hamper.updatedAt)}</p></div><StatusBadge status={hamper.status} /></div>
            <div className="mt-4 flex items-center justify-between"><div><p className="font-semibold">{formatPrice(hamper.pricing)}</p><p className="text-xs text-muted">{hamper.isFeatured ? "Featured" : "Not featured"}</p></div><div className="flex gap-3 text-sm"><Link href={`/admin/hampers/${hamper._id}/edit`} className="font-medium text-primary hover:underline">Edit</Link><button type="button" className="font-medium text-danger hover:underline" onClick={() => onDelete(hamper)}>Delete</button></div></div>
          </article>
        ))}
      </div>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted"><tr>{["Image", "Hamper", "Hamper ID", "Price", "Status", "Featured", "Updated", "Actions"].map((heading) => <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}</tr></thead>
          <tbody className={loading ? "opacity-60" : ""}>{hampers.map((hamper) => <tr key={hamper._id} className="border-b border-border last:border-0"><td className="px-4 py-3"><HamperThumbnail hamper={hamper} /></td><td className="px-4 py-3"><p className="max-w-56 truncate font-medium">{hamper.name}</p></td><td className="px-4 py-3 text-muted">{hamper.hamperId}</td><td className="px-4 py-3 font-medium">{formatPrice(hamper.pricing)}</td><td className="px-4 py-3"><StatusBadge status={hamper.status} /></td><td className="px-4 py-3">{hamper.isFeatured ? "Yes" : "—"}</td><td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(hamper.updatedAt)}</td><td className="px-4 py-3"><div className="flex gap-3"><Link href={`/admin/hampers/${hamper._id}/edit`} className="font-medium text-primary hover:underline">Edit</Link><button type="button" className="font-medium text-danger hover:underline" onClick={() => onDelete(hamper)}>Delete</button></div></td></tr>)}</tbody>
        </table>
      </div>
    </>
  );
}

function HamperPagination({ pagination, loading, onPage }: { pagination: HampersResponse["pagination"]; loading: boolean; onPage: (page: number) => void }) {
  const start = (pagination.page - 1) * pagination.limit + 1;
  const end = Math.min(pagination.page * pagination.limit, pagination.total);
  const first = Math.max(1, Math.min(pagination.page - 2, pagination.totalPages - 4));
  const last = Math.min(pagination.totalPages, first + 4);
  const pages = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
  return <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted">Showing {start}–{end} of {pagination.total} hampers</p><div className="flex flex-wrap items-center gap-2"><Button variant="secondary" disabled={loading || pagination.page <= 1} onClick={() => onPage(pagination.page - 1)}>Previous</Button>{pages.map((page) => <button key={page} type="button" disabled={loading} aria-current={page === pagination.page ? "page" : undefined} className={`size-10 rounded-md border text-sm font-medium ${page === pagination.page ? "border-primary bg-primary text-white" : "border-border bg-surface hover:bg-background"}`} onClick={() => onPage(page)}>{page}</button>)}<Button variant="secondary" disabled={loading || pagination.page >= pagination.totalPages} onClick={() => onPage(pagination.page + 1)}>Next</Button></div></div>;
}
