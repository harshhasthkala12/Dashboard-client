"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getDiscounts, stopDiscount, deleteDiscount, discountError, DISCOUNT_STATUSES, type Discount, type DiscountStatus, type DiscountListResponse } from "@/lib/api/discounts";
import { useAppSelector } from "@/store/hooks";
import { DiscountForm } from "./DiscountForm";
import { DiscountDialog } from "./DiscountDialog";

type Filters = { search: string; status: "" | DiscountStatus; sort: "newest" | "oldest" | "start" };
const emptyFilters: Filters = { search: "", status: "", sort: "newest" };
const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const statusStyles: Record<DiscountStatus, string> = { ACTIVE: "bg-green-50 text-success", STOPPED: "bg-red-50 text-danger", EXPIRED: "bg-gray-100 text-muted", SCHEDULED: "bg-amber-50 text-warning" };
function StatusBadge({ status }: { status: DiscountStatus }) {
  return <span className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${statusStyles[status]}`}>{status}</span>;
}
function displayValue(discount: Discount) {
  return discount.discountType === "PERCENTAGE" ? `${discount.value}%` : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(discount.value);
}
function displayDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function DiscountsList() {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [draft, setDraft] = useState<Filters>(emptyFilters);
  const [applied, setApplied] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DiscountListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [formDiscount, setFormDiscount] = useState<Discount | "new" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Discount | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const mutationRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    requestRef.current = controller;
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setLoadError(null);
      getDiscounts({ page, limit: 20, search: applied.search || undefined, status: applied.status || undefined, sortBy: applied.sort === "start" ? "startAt" : "createdAt", sortOrder: applied.sort === "newest" ? "desc" : "asc" }, token, controller.signal)
        .then((result) => {
          if (controller.signal.aborted) return;
          const lastPage = Math.max(1, result.pagination.totalPages);
          if (page > lastPage) { setPage(lastPage); return; }
          setData(result);
        })
        .catch((cause: unknown) => { if (!controller.signal.aborted) setLoadError(discountError(cause)); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    });
    return () => controller.abort();
  }, [token, applied, page, reload]);

  // Refresh at visible date boundaries and on focus; the server owns status calculation.
  useEffect(() => {
    if (!data || loading || busy || formDiscount || pendingDelete || loadError) return;
    const now = Date.now();
    const boundaries = data.discounts.filter((discount) => discount.status !== "STOPPED").flatMap((discount) => [Date.parse(discount.startAt), Date.parse(discount.endAt) + 1]).filter((value) => value > now);
    const delay = Math.min(60_000, ...boundaries.map((value) => value - now));
    const refresh = () => { if (document.visibilityState === "visible") setReload((value) => value + 1); };
    const timer = setTimeout(refresh, delay);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => { clearTimeout(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
  }, [data, loading, busy, formDiscount, pendingDelete, loadError]);

  function refreshAfterMutation() {
    requestRef.current?.abort();
    setReload((value) => value + 1);
  }
  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setApplied({ ...draft, search: draft.search.trim() });
  }
  async function stop(discount: Discount) {
    if (!token || mutationRef.current) return;
    mutationRef.current = true;
    setBusy(discount.discountId);
    setNotice(null);
    requestRef.current?.abort();
    setLoading(false);
    try {
      const stopped = await stopDiscount(discount.discountId, token);
      setData((current) => current ? { ...current, discounts: current.discounts.map((entry) => entry.discountId === discount.discountId ? stopped : entry) } : current);
      setNotice({ kind: "success", text: `${discount.discountId} stopped successfully.` });
      refreshAfterMutation();
    } catch (cause) { setNotice({ kind: "error", text: discountError(cause) }); }
    finally { mutationRef.current = false; setBusy(null); }
  }
  async function confirmDelete() {
    if (!token || !pendingDelete || mutationRef.current) return;
    mutationRef.current = true;
    setBusy(pendingDelete.discountId);
    setDeleteError(null);
    requestRef.current?.abort();
    setLoading(false);
    try {
      await deleteDiscount(pendingDelete.discountId, token);
      setData((current) => current ? { ...current, discounts: current.discounts.filter((entry) => entry.discountId !== pendingDelete.discountId) } : current);
      setNotice({ kind: "success", text: `${pendingDelete.discountId} deleted successfully.` });
      setPendingDelete(null);
      refreshAfterMutation();
    } catch (cause) { setDeleteError(discountError(cause)); }
    finally { mutationRef.current = false; setBusy(null); }
  }
  function actions(discount: Discount) {
    const disabled = loading || Boolean(busy) || !token;
    return <div className="flex flex-wrap gap-3">
      <Button type="button" variant="secondary" disabled={disabled} aria-label={`Edit ${discount.discountId}`} onClick={() => setFormDiscount(discount)}>Edit</Button>
      <Button type="button" variant="secondary" disabled={disabled || discount.status === "STOPPED"} aria-label={`Stop ${discount.discountId}`} onClick={() => stop(discount)}>{busy === discount.discountId && !pendingDelete ? "Stopping..." : "Stop"}</Button>
      <Button type="button" variant="secondary" className="text-danger" disabled={disabled} aria-label={`Delete ${discount.discountId}`} onClick={() => { setDeleteError(null); setPendingDelete(discount); }}>Delete</Button>
    </div>;
  }

  return <>
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h1 className="text-2xl font-semibold tracking-tight">Discounts</h1><p className="mt-1 text-sm text-muted">Manage offers and their active periods.</p></div><Button type="button" disabled={!token || Boolean(busy)} onClick={() => setFormDiscount("new")}>+ Create Discount</Button></div>
    {notice && <div role={notice.kind === "success" ? "status" : "alert"} className={`mb-4 flex items-center justify-between gap-3 rounded-md border p-3 text-sm ${notice.kind === "success" ? "border-green-200 bg-green-50 text-success" : "border-red-200 bg-red-50 text-danger"}`}><p>{notice.text}</p><button type="button" className="font-medium underline" onClick={() => setNotice(null)}>Dismiss</button></div>}
    <Card className="mb-5"><form onSubmit={applyFilters} className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_180px_180px_auto]"><label className="text-sm font-medium">Search<input className={`${fieldClass} mt-1.5`} placeholder="Search by title..." maxLength={200} value={draft.search} onChange={(event) => setDraft({ ...draft, search: event.target.value })} /></label><label className="text-sm font-medium">Status<select className={`${fieldClass} mt-1.5`} value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as Filters["status"] })}><option value="">All statuses</option>{DISCOUNT_STATUSES.map((status) => <option key={status} value={status}>{status}</option>)}</select></label><label className="text-sm font-medium">Sort by<select className={`${fieldClass} mt-1.5`} value={draft.sort} onChange={(event) => setDraft({ ...draft, sort: event.target.value as Filters["sort"] })}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="start">Start date</option></select></label><div className="flex gap-3"><Button type="submit" className="flex-1" disabled={loading || Boolean(busy)}>Apply</Button><Button type="button" variant="secondary" className="flex-1" disabled={loading || Boolean(busy)} onClick={() => { setDraft(emptyFilters); setApplied(emptyFilters); setPage(1); }}>Reset</Button></div></form></Card>
    {loadError && <Card className="mb-4"><p role="alert" className="text-sm text-danger">{loadError}</p><Button type="button" variant="secondary" className="mt-3" onClick={() => setReload((value) => value + 1)}>Retry</Button></Card>}
    {loading && <p role="status" className="mb-3 text-sm text-muted">Loading discounts...</p>}
    {data?.discounts.length ? <div aria-busy={loading} className={loading ? "opacity-60" : ""}>
      <div className="grid gap-3 md:hidden">{data.discounts.map((discount) => <Card key={discount.discountId}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xs text-muted">{discount.discountId}</p><h2 className="mt-1 break-words font-semibold">{discount.title}</h2></div><StatusBadge status={discount.status} /></div><dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-muted">Mode</dt><dd>{discount.discountMode === "FLAT" ? "Flat" : "Up To"}</dd></div><div><dt className="text-muted">Type</dt><dd>{discount.discountType === "AMOUNT" ? "Amount" : "Percentage"}</dd></div><div><dt className="text-muted">Value</dt><dd className="font-medium">{displayValue(discount)}</dd></div><div className="col-span-2"><dt className="text-muted">Period</dt><dd>{displayDate(discount.startAt)} → {displayDate(discount.endAt)}</dd></div></dl><div className="mt-4 border-t border-border pt-3">{actions(discount)}</div></Card>)}</div>
      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block"><table className="w-full min-w-[1100px] text-left text-sm"><thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted"><tr>{["ID", "Title", "Mode", "Type", "Value", "Period", "Status", "Actions"].map((title) => <th key={title} scope="col" className="px-4 py-3 font-semibold">{title}</th>)}</tr></thead><tbody>{data.discounts.map((discount) => <tr key={discount.discountId} className="border-b border-border last:border-0"><td className="whitespace-nowrap px-4 py-3 font-medium">{discount.discountId}</td><td className="max-w-64 break-words px-4 py-3 font-medium">{discount.title}</td><td className="whitespace-nowrap px-4 py-3">{discount.discountMode === "FLAT" ? "Flat" : "Up To"}</td><td className="px-4 py-3">{discount.discountType === "AMOUNT" ? "Amount" : "Percentage"}</td><td className="whitespace-nowrap px-4 py-3 font-medium">{displayValue(discount)}</td><td className="whitespace-nowrap px-4 py-3 text-muted"><p>{displayDate(discount.startAt)}</p><p>→ {displayDate(discount.endAt)}</p></td><td className="px-4 py-3"><StatusBadge status={discount.status} /></td><td className="px-4 py-3">{actions(discount)}</td></tr>)}</tbody></table></div>
    </div> : !loading && !loadError && <Card className="py-10 text-center"><p className="font-medium">No discounts found.</p><p className="mt-1 text-sm text-muted">{applied.search || applied.status ? "Try another search or reset the filters." : "Create your first discount to get started."}</p></Card>}
    {data && data.pagination.total > 0 && <div className="mt-4 flex flex-col gap-3 text-sm sm:flex-row sm:items-center sm:justify-between"><p className="text-muted">Showing {data.discounts.length} of {data.pagination.total} discounts</p><div className="flex items-center gap-3"><Button type="button" variant="secondary" disabled={loading || Boolean(busy) || page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span>Page {page} of {Math.max(1, data.pagination.totalPages)}</span><Button type="button" variant="secondary" disabled={loading || Boolean(busy) || page >= data.pagination.totalPages} onClick={() => setPage((value) => value + 1)}>Next</Button></div></div>}
    {formDiscount && token && <DiscountForm discount={formDiscount === "new" ? undefined : formDiscount} token={token} onClose={() => setFormDiscount(null)} onSaved={(saved) => { setNotice({ kind: "success", text: `${saved.discountId} ${formDiscount === "new" ? "created" : "updated"} successfully.` }); setFormDiscount(null); setData((current) => current ? { ...current, discounts: current.discounts.map((entry) => entry.discountId === saved.discountId ? saved : entry) } : current); refreshAfterMutation(); }} />}
    {pendingDelete && <DiscountDialog title="Delete discount?" busy={Boolean(busy)} onClose={() => setPendingDelete(null)}><p className="text-sm text-muted">Delete &quot;{pendingDelete.title}&quot; ({pendingDelete.discountId})? This cannot be undone.</p>{deleteError && <p role="alert" className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{deleteError}</p>}<div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="secondary" autoFocus disabled={Boolean(busy)} onClick={() => setPendingDelete(null)}>Cancel</Button><Button type="button" disabled={Boolean(busy)} onClick={confirmDelete}>{busy ? "Deleting..." : "Delete Discount"}</Button></div></DiscountDialog>}
  </>;
}
