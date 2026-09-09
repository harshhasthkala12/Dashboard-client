"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  deleteOrder,
  deleteOrdersByCustomer,
  getOrders,
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  orderError,
  updateOrderStatus,
  type Order,
  type OrderListResponse,
  type OrderQueryParams,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
  type UpdateOrderStatusPayload,
} from "@/lib/api/orders";
import { useAppSelector } from "@/store/hooks";
import { ManualOrderModal } from "./ManualOrderModal";
import {
  formatEnumLabel,
  OrderStatusBadge,
  PaymentStatusBadge,
} from "./OrderBadges";
import { OrderDialog } from "./OrderDialog";
import { OrderStatusEditor } from "./OrderStatusEditor";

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
type Notice = { kind: "success" | "error" | "info"; text: string };
type Mutation = "status" | "delete" | "customer";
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

function updatedOrder(order: Order, payload: UpdateOrderStatusPayload): Order {
  return {
    ...order,
    status: payload.status ?? order.status,
    payment: payload.paymentStatus
      ? { ...order.payment, status: payload.paymentStatus }
      : order.payment,
  };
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
  const [manualOrderOpen, setManualOrderOpen] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [pendingStatus, setPendingStatus] = useState<Order | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Order | null>(null);
  const [deleteCustomerOpen, setDeleteCustomerOpen] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<Mutation | null>(null);
  const mutationRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);

  const loadOrders = useCallback(
    (signal?: AbortSignal) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      getOrders(buildQuery(applied, page), token, signal)
        .then((result) => {
          if (!signal?.aborted) setData(result);
        })
        .catch((requestError: unknown) => {
          if (
            requestError instanceof DOMException &&
            requestError.name === "AbortError"
          ) return;
          setError(orderError(requestError));
        })
        .finally(() => {
          if (!signal?.aborted) setLoading(false);
        });
    },
    [applied, page, token],
  );

  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;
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

  function stopListRequest() {
    requestRef.current?.abort();
    setLoading(false);
  }

  function updatePaginationAfterRemoval(current: OrderListResponse, count = 1) {
    const total = Math.max(0, current.pagination.total - count);
    return {
      ...current.pagination,
      total,
      totalPages: Math.ceil(total / current.pagination.limit),
    };
  }

  async function saveQuickStatus(payload: UpdateOrderStatusPayload) {
    if (!token || !pendingStatus || mutationRef.current) return;
    const target = pendingStatus;
    mutationRef.current = true;
    setBusy("status");
    setNotice(null);
    stopListRequest();
    try {
      await updateOrderStatus(target.orderNumber, payload, token);
      const nextOrder = updatedOrder(target, payload);
      const remainsVisible =
        (!applied.status || nextOrder.status === applied.status) &&
        (!applied.paymentStatus ||
          nextOrder.payment?.status === applied.paymentStatus);
      const total = remainsVisible
        ? data?.pagination.total ?? 0
        : Math.max(0, (data?.pagination.total ?? 1) - 1);
      const lastPage = Math.max(1, Math.ceil(total / LIMIT));
      setData((current) => {
        if (!current) return current;
        if (!remainsVisible) {
          return {
            ...current,
            orders: current.orders.filter(
              (entry) => entry.orderNumber !== target.orderNumber,
            ),
            pagination: updatePaginationAfterRemoval(current),
          };
        }
        return {
          ...current,
          orders: current.orders.map((entry) =>
            entry.orderNumber === target.orderNumber
              ? updatedOrder(entry, payload)
              : entry,
          ),
        };
      });
      setPendingStatus(null);
      setNotice({
        kind: "success",
        text: `Order #${target.orderNumber} updated successfully.`,
      });
      if (!remainsVisible && page > lastPage) setPage(lastPage);
    } finally {
      mutationRef.current = false;
      setBusy(null);
    }
  }

  async function confirmDelete() {
    if (!token || !pendingDelete || mutationRef.current) return;
    const target = pendingDelete;
    mutationRef.current = true;
    setBusy("delete");
    setDialogError(null);
    setNotice(null);
    stopListRequest();
    try {
      await deleteOrder(target.orderNumber, token);
      const total = Math.max(0, (data?.pagination.total ?? 1) - 1);
      const lastPage = Math.max(1, Math.ceil(total / LIMIT));
      setData((current) =>
        current
          ? {
              ...current,
              orders: current.orders.filter(
                (entry) => entry.orderNumber !== target.orderNumber,
              ),
              pagination: updatePaginationAfterRemoval(current),
            }
          : current,
      );
      setPendingDelete(null);
      setNotice({
        kind: "success",
        text: `Order #${target.orderNumber} deleted successfully.`,
      });
      if (page > lastPage) setPage(lastPage);
    } catch (cause) {
      setDialogError(orderError(cause));
    } finally {
      mutationRef.current = false;
      setBusy(null);
    }
  }

  async function confirmDeleteByCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = customerName.trim();
    if (!token || !name || mutationRef.current) return;
    mutationRef.current = true;
    setBusy("customer");
    setDialogError(null);
    setNotice(null);
    stopListRequest();
    try {
      const result = await deleteOrdersByCustomer(name, token);
      setDeleteCustomerOpen(false);
      setCustomerName("");
      setPage(1);
      setReloadCount((count) => count + 1);
      setNotice(
        result.deletedCount === 0
          ? { kind: "info", text: `No orders were found for ${name}.` }
          : {
              kind: "success",
              text: `${result.deletedCount} ${result.deletedCount === 1 ? "order" : "orders"} deleted successfully.`,
            },
      );
    } catch (cause) {
      setDialogError(orderError(cause));
    } finally {
      mutationRef.current = false;
      setBusy(null);
    }
  }

  const hasFilters = Object.entries(applied).some(
    ([key, value]) => key !== "sort" && value !== "",
  );
  const actionsDisabled = loading || Boolean(busy) || !token;

  return (
    <>
      <div className="mb-4 flex justify-end"><Button type="button" className="w-full sm:w-auto" disabled={!token || Boolean(busy)} onClick={() => setManualOrderOpen(true)}>+ Add Offline Order</Button></div>
      {notice && <div role={notice.kind === "error" ? "alert" : "status"} className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border p-3 text-sm ${notice.kind === "success" ? "border-green-200 bg-green-50 text-success" : notice.kind === "error" ? "border-red-200 bg-red-50 text-danger" : "border-border bg-surface text-foreground"}`}><p>{notice.text}</p><button type="button" className="font-medium underline" onClick={() => setNotice(null)}>Dismiss</button></div>}
      {createdOrder && <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-success"><p>Offline order #{createdOrder.orderNumber} created successfully. <Link className="font-semibold underline" href={`/orders/${encodeURIComponent(createdOrder.orderNumber)}`}>View order</Link></p><button type="button" className="font-medium underline" onClick={() => setCreatedOrder(null)}>Dismiss</button></div>}
      {manualOrderOpen && token && <ManualOrderModal token={token} onClose={() => setManualOrderOpen(false)} onCreated={(order) => { setCreatedOrder(order); setManualOrderOpen(false); setReloadCount((count) => count + 1); }} />}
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
          <Button type="submit" disabled={loading || Boolean(busy)}>Search</Button>
          <Button type="button" variant="secondary" className="text-danger" disabled={actionsDisabled} onClick={() => { setDialogError(null); setDeleteCustomerOpen(true); }}>Delete Customer Orders</Button>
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
        <div className="mt-4 flex flex-wrap gap-3"><Button type="submit" disabled={loading || Boolean(busy)}>Apply Filters</Button><Button type="button" variant="secondary" disabled={loading || Boolean(busy)} onClick={resetFilters}>Reset</Button></div>
      </form>

      {error && <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-danger"><p>{error}</p><Button variant="secondary" className="mt-3" onClick={() => setReloadCount((count) => count + 1)}>Retry</Button></div>}
      {loading && !data ? (
        <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">Loading orders...</div>
      ) : data?.orders.length ? (
        <OrderResults orders={data.orders} loading={loading} actionsDisabled={actionsDisabled} onChangeStatus={setPendingStatus} onDelete={(order) => { setDialogError(null); setPendingDelete(order); }} />
      ) : !error ? (
        <div className="rounded-lg border border-border bg-surface p-10 text-center"><p className="font-medium">No orders found.</p>{hasFilters && <><p className="mt-1 text-sm text-muted">You can try clearing the filters.</p><Button variant="secondary" className="mt-4" onClick={resetFilters}>Clear Filters</Button></>}</div>
      ) : null}

      {data && data.pagination.total > 0 && (
        <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted">Showing {data.orders.length} of {data.pagination.total} orders</p><div className="flex items-center gap-3"><Button variant="secondary" disabled={loading || Boolean(busy) || data.pagination.page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span>Page {data.pagination.page} of {Math.max(data.pagination.totalPages, 1)}</span><Button variant="secondary" disabled={loading || Boolean(busy) || data.pagination.page >= data.pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>
      )}

      {pendingStatus && <OrderDialog title={`Change Status · #${pendingStatus.orderNumber}`} busy={busy === "status"} onClose={() => setPendingStatus(null)}><OrderStatusEditor status={pendingStatus.status} paymentStatus={pendingStatus.payment?.status} onSave={saveQuickStatus} onCancel={() => setPendingStatus(null)} /></OrderDialog>}

      {pendingDelete && <OrderDialog title="Delete order?" busy={busy === "delete"} onClose={() => setPendingDelete(null)}><p className="text-sm text-muted">This will permanently delete this order.</p><dl className="mt-4 rounded-md border border-border p-4 text-sm"><div className="flex justify-between gap-4"><dt className="text-muted">Order Number</dt><dd className="font-medium">#{pendingDelete.orderNumber}</dd></div><div className="mt-3 flex justify-between gap-4"><dt className="text-muted">Customer Name</dt><dd className="text-right font-medium">{pendingDelete.customer?.customerName || "Guest customer"}</dd></div><div className="mt-3 flex justify-between gap-4"><dt className="text-muted">Grand Total</dt><dd className="font-medium">{formatAmount(pendingDelete.pricing?.grandTotal)}</dd></div></dl>{dialogError && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{dialogError}</p>}<div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" autoFocus disabled={busy === "delete"} onClick={() => setPendingDelete(null)}>Cancel</Button><Button type="button" disabled={busy === "delete"} onClick={confirmDelete}>{busy === "delete" && <span aria-hidden="true" className="mr-2 size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{busy === "delete" ? "Deleting..." : "Delete Order"}</Button></div></OrderDialog>}

      {deleteCustomerOpen && <OrderDialog title="Delete Customer Orders?" busy={busy === "customer"} onClose={() => { setDeleteCustomerOpen(false); setCustomerName(""); }}><form onSubmit={confirmDeleteByCustomer} aria-busy={busy === "customer"}><p className="mb-5 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">This will permanently delete every order belonging to this customer.</p><Input id="delete-customer-name" label="Customer Name" autoFocus required maxLength={200} disabled={busy === "customer"} value={customerName} onChange={(event) => { setCustomerName(event.target.value); setDialogError(null); }} />{dialogError && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{dialogError}</p>}<div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" disabled={busy === "customer"} onClick={() => { setDeleteCustomerOpen(false); setCustomerName(""); }}>Cancel</Button><Button type="submit" disabled={!customerName.trim() || busy === "customer"}>{busy === "customer" && <span aria-hidden="true" className="mr-2 size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{busy === "customer" ? "Deleting..." : "Delete All Orders"}</Button></div></form></OrderDialog>}
    </>
  );
}

function OrderActions({ order, disabled, onChangeStatus, onDelete }: { order: Order; disabled: boolean; onChangeStatus: (order: Order) => void; onDelete: (order: Order) => void }) {
  return <div className="flex flex-wrap items-center gap-2"><Link href={`/orders/${encodeURIComponent(order.orderNumber)}`} className="inline-flex min-h-10 items-center font-medium text-primary hover:underline">View</Link><Button type="button" variant="secondary" className="px-3" disabled={disabled} onClick={() => onChangeStatus(order)}>Change Status</Button><Button type="button" variant="secondary" className="px-3 text-danger" disabled={disabled} onClick={() => onDelete(order)}>Delete</Button></div>;
}

function OrderResults({ orders, loading, actionsDisabled, onChangeStatus, onDelete }: { orders: Order[]; loading: boolean; actionsDisabled: boolean; onChangeStatus: (order: Order) => void; onDelete: (order: Order) => void }) {
  return <><div className={`grid gap-3 md:hidden ${loading ? "opacity-60" : ""}`}>{orders.map((order) => <article key={order.orderNumber} className="rounded-lg border border-border bg-surface p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold">#{order.orderNumber}</p><p className="mt-1 text-sm text-muted">{order.customer?.customerName || "Guest customer"}</p></div><OrderStatusBadge status={order.status} /></div><div className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><p className="text-xs text-muted">Total</p><p className="font-medium">{formatAmount(order.pricing?.grandTotal)}</p></div><div><p className="text-xs text-muted">Payment</p><p>{formatEnumLabel(order.payment?.method)}</p></div><div><p className="text-xs text-muted">Created</p><p>{formatDate(order.createdAt)}</p></div><div><PaymentStatusBadge status={order.payment?.status} /></div></div><div className="mt-4 border-t border-border pt-3"><OrderActions order={order} disabled={actionsDisabled} onChangeStatus={onChangeStatus} onDelete={onDelete} /></div></article>)}</div><div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block"><table className="w-full min-w-[1180px] text-left text-sm"><thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted"><tr>{["Order", "Customer", "Contact", "Total", "Payment Method", "Payment Status", "Order Status", "Created", "Actions"].map((heading) => <th key={heading} className="px-4 py-3 font-semibold">{heading}</th>)}</tr></thead><tbody className={loading ? "opacity-60" : ""}>{orders.map((order) => <tr key={order.orderNumber} className="border-b border-border last:border-0"><td className="px-4 py-3 font-medium">#{order.orderNumber}</td><td className="px-4 py-3">{order.customer?.customerName || "Guest customer"}</td><td className="px-4 py-3 text-muted"><p>{order.customer?.guestEmail || "—"}</p><p>{order.customer?.guestPhone || ""}</p></td><td className="px-4 py-3 font-medium">{formatAmount(order.pricing?.grandTotal)}</td><td className="px-4 py-3">{formatEnumLabel(order.payment?.method)}</td><td className="px-4 py-3"><PaymentStatusBadge status={order.payment?.status} /></td><td className="px-4 py-3"><OrderStatusBadge status={order.status} /></td><td className="whitespace-nowrap px-4 py-3 text-muted">{formatDate(order.createdAt)}</td><td className="px-4 py-3"><OrderActions order={order} disabled={actionsDisabled} onChangeStatus={onChangeStatus} onDelete={onDelete} /></td></tr>)}</tbody></table></div></>;
}
