"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { ApiError } from "@/lib/api/client";
import {
  getOrders,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type Order,
  type OrderListResponse,
  type OrderQueryParams,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/lib/api/orders";
import { useAppSelector } from "@/store/hooks";
import {
  formatEnumLabel,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "./OrderBadges";

const LIMIT = 20;
type FilterForm = {
  search: string;
  from: string;
  to: string;
  month: string;
  minPrice: string;
  maxPrice: string;
  status: "" | OrderStatus;
  paymentMethod: "" | PaymentMethod;
  paymentStatus: "" | PaymentStatus;
  sort: "newest" | "oldest" | "highest" | "lowest";
};
const emptyFilters: FilterForm = {
  search: "",
  from: "",
  to: "",
  month: "",
  minPrice: "",
  maxPrice: "",
  status: "",
  paymentMethod: "",
  paymentStatus: "",
  sort: "newest",
};
const fieldClass =
  "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:bg-background disabled:text-muted";

function buildQuery(filters: FilterForm, page: number): OrderQueryParams {
  const sort = {
    newest: ["createdAt", "desc"],
    oldest: ["createdAt", "asc"],
    highest: ["pricing.grandTotal", "desc"],
    lowest: ["pricing.grandTotal", "asc"],
  }[filters.sort] as [OrderQueryParams["sortBy"], OrderQueryParams["sortOrder"]];
  return {
    page,
    limit: LIMIT,
    ...(filters.search.trim() ? { search: filters.search.trim() } : {}),
    ...(filters.month ? { month: filters.month } : {}),
    ...(!filters.month && filters.from ? { from: filters.from } : {}),
    ...(!filters.month && filters.to ? { to: filters.to } : {}),
    ...(filters.minPrice !== "" ? { minPrice: Number(filters.minPrice) } : {}),
    ...(filters.maxPrice !== "" ? { maxPrice: Number(filters.maxPrice) } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.paymentMethod ? { paymentMethod: filters.paymentMethod } : {}),
    ...(filters.paymentStatus ? { paymentStatus: filters.paymentStatus } : {}),
    sortBy: sort[0],
    sortOrder: sort[1],
  };
}

function formatAmount(value?: number) {
  return value === undefined
    ? "—"
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}

function formatDate(value?: string) {
  return value
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value))
    : "—";
}

function getApiMessage(error: unknown) {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";
  if (error.status !== 400) return "Something went wrong. Please try again.";
  const data = error.data as { message?: string | string[] } | string | null;
  if (typeof data === "string") return data;
  if (Array.isArray(data?.message)) return data.message.join(" ");
  return typeof data?.message === "string" ? data.message : "Invalid filters.";
}

export function OrdersList() {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [draft, setDraft] = useState<FilterForm>(emptyFilters);
  const [applied, setApplied] = useState<FilterForm>(emptyFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrderListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);

  const loadOrders = useCallback(
    (signal?: AbortSignal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      getOrders(buildQuery(applied, page), token, signal)
        .then(setData)
        .catch((requestError: unknown) => {
          if (
            requestError instanceof DOMException &&
            requestError.name === "AbortError"
          ) return;
          setError(getApiMessage(requestError));
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [applied, page, token],
  );

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) loadOrders(controller.signal);
    });
    return () => controller.abort();
  }, [loadOrders, reloadCount]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      draft.minPrice !== "" &&
      draft.maxPrice !== "" &&
      Number(draft.minPrice) > Number(draft.maxPrice)
    ) {
      setError("Minimum price cannot exceed maximum price.");
      return;
    }
    setPage(1);
    setApplied({ ...draft });
  }

  function resetFilters() {
    setDraft(emptyFilters);
    setApplied(emptyFilters);
    setPage(1);
  }

  const hasFilters = Object.entries(applied).some(
    ([key, value]) => key !== "sort" && value !== "",
  );

  return (
    <>
      <form
        onSubmit={applyFilters}
        className="mb-5 rounded-lg border border-border bg-surface p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            aria-label="Search orders"
            placeholder="Search orders..."
            className={`${fieldClass} flex-1`}
            maxLength={200}
            value={draft.search}
            onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
          />
          <Button type="submit" disabled={loading}>Search</Button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-medium">Month<input type="month" className={`${fieldClass} mt-1.5`} value={draft.month} onChange={(event) => setDraft((value) => ({ ...value, month: event.target.value, from: "", to: "" }))} /></label>
          <label className="text-sm font-medium">From<input type="date" disabled={Boolean(draft.month)} className={`${fieldClass} mt-1.5`} value={draft.from} onChange={(event) => setDraft((value) => ({ ...value, from: event.target.value, month: "" }))} /></label>
          <label className="text-sm font-medium">To<input type="date" disabled={Boolean(draft.month)} className={`${fieldClass} mt-1.5`} value={draft.to} onChange={(event) => setDraft((value) => ({ ...value, to: event.target.value, month: "" }))} /></label>
          <label className="text-sm font-medium">Minimum Price<input type="number" min="0" step="any" className={`${fieldClass} mt-1.5`} value={draft.minPrice} onChange={(event) => setDraft((value) => ({ ...value, minPrice: event.target.value }))} /></label>
          <label className="text-sm font-medium">Maximum Price<input type="number" min="0" step="any" className={`${fieldClass} mt-1.5`} value={draft.maxPrice} onChange={(event) => setDraft((value) => ({ ...value, maxPrice: event.target.value }))} /></label>
          <label className="text-sm font-medium">Order Status<select className={`${fieldClass} mt-1.5`} value={draft.status} onChange={(event) => setDraft((value) => ({ ...value, status: event.target.value as FilterForm["status"] }))}><option value="">All statuses</option>{ORDER_STATUSES.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}</select></label>
          <label className="text-sm font-medium">Payment Method<select className={`${fieldClass} mt-1.5`} value={draft.paymentMethod} onChange={(event) => setDraft((value) => ({ ...value, paymentMethod: event.target.value as FilterForm["paymentMethod"] }))}><option value="">All payment methods</option>{PAYMENT_METHODS.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}</select></label>
          <label className="text-sm font-medium">Payment Status<select className={`${fieldClass} mt-1.5`} value={draft.paymentStatus} onChange={(event) => setDraft((value) => ({ ...value, paymentStatus: event.target.value as FilterForm["paymentStatus"] }))}><option value="">All payment statuses</option>{PAYMENT_STATUSES.map((value) => <option key={value} value={value}>{formatEnumLabel(value)}</option>)}</select></label>
          <label className="text-sm font-medium">Sort By<select className={`${fieldClass} mt-1.5`} value={draft.sort} onChange={(event) => setDraft((value) => ({ ...value, sort: event.target.value as FilterForm["sort"] }))}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="highest">Highest amount</option><option value="lowest">Lowest amount</option></select></label>
        </div>
        <div className="mt-4 flex flex-wrap gap-3"><Button type="submit" disabled={loading}>Apply Filters</Button><Button type="button" variant="secondary" disabled={loading} onClick={resetFilters}>Reset</Button></div>
      </form>

      {error && <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-danger"><p>{error}</p><Button variant="secondary" className="mt-3" onClick={() => setReloadCount((count) => count + 1)}>Retry</Button></div>}
      {loading && !data ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">Loading orders...</div>
      ) : data?.orders.length ? (
        <OrderResults orders={data.orders} loading={loading} />
      ) : !error ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center"><p className="font-medium">No orders found.</p>{hasFilters && <><p className="mt-1 text-sm text-muted">You can try clearing the filters.</p><Button variant="secondary" className="mt-4" onClick={resetFilters}>Clear Filters</Button></>}</div>
      ) : null}

      {data && data.pagination.total > 0 && (
        <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted">Showing {data.orders.length} of {data.pagination.total} orders</p><div className="flex items-center gap-3"><Button variant="secondary" disabled={loading || data.pagination.page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span>Page {data.pagination.page} of {Math.max(data.pagination.totalPages, 1)}</span><Button variant="secondary" disabled={loading || data.pagination.page >= data.pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>
      )}
    </>
  );
}

function OrderResults({ orders, loading }: { orders: Order[]; loading: boolean }) {
  return <><div className={`grid gap-3 md:hidden ${loading ? "opacity-60" : ""}`}>{orders.map((order) => <article key={order.orderNumber} className="rounded-lg border border-border bg-surface p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">#{order.orderNumber}</p><p className="mt-1 text-sm text-muted">{order.customer?.customerName || "Guest customer"}</p></div><OrderStatusBadge status={order.status} /></div><div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-muted">Total</p><p className="font-medium">{formatAmount(order.pricing?.grandTotal)}</p></div><div><p className="text-xs text-muted">Payment</p><p>{formatEnumLabel(order.payment?.method)}</p></div><div><p className="text-xs text-muted">Created</p><p>{formatDate(order.createdAt)}</p></div><div><PaymentStatusBadge status={order.payment?.status} /></div></div><Link href={`/orders/${encodeURIComponent(order.orderNumber)}`} className="mt-4 inline-block border-t border-border pt-3 text-sm font-medium text-primary hover:underline">View</Link></article>)}</div><div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block"><table className="w-full min-w-[900px] text-left text-sm"><thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted"><tr>{["Order", "Customer", "Contact", "Total", "Payment Method", "Payment Status", "Order Status", "Created", "Action"].map((heading) => <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}</tr></thead><tbody className={loading ? "opacity-60" : ""}>{orders.map((order) => <tr key={order.orderNumber} className="border-b border-border last:border-0"><td className="px-4 py-3 font-medium">#{order.orderNumber}</td><td className="px-4 py-3">{order.customer?.customerName || "Guest customer"}</td><td className="px-4 py-3 text-muted"><p>{order.customer?.guestEmail || "—"}</p><p>{order.customer?.guestPhone || ""}</p></td><td className="px-4 py-3 font-medium">{formatAmount(order.pricing?.grandTotal)}</td><td className="px-4 py-3">{formatEnumLabel(order.payment?.method)}</td><td className="px-4 py-3"><PaymentStatusBadge status={order.payment?.status} /></td><td className="px-4 py-3"><OrderStatusBadge status={order.status} /></td><td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(order.createdAt)}</td><td className="px-4 py-3"><Link href={`/orders/${encodeURIComponent(order.orderNumber)}`} className="font-medium text-primary hover:underline">View</Link></td></tr>)}</tbody></table></div></>;
}
