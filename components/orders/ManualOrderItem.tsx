"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { getProducts, type Product } from "@/lib/api/products";
import { manualOrderError, moneyInPaise, type ManualItem } from "@/lib/utils/manual-order";

export const selectClass = "mt-1.5 min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:text-muted";
export const formatMoney = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(value);

function Preview({ url, name }: { url?: string; name: string }) {
  return url ? <Image unoptimized src={url} alt={name} width={56} height={56} className="size-14 shrink-0 rounded-md border border-border object-cover" /> : <div className="flex size-14 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">No image</div>;
}

export function ManualOrderItem({ item, index, token, disabled, canRemove, onChange, onRemove }: {
  item: ManualItem; index: number; token: string; disabled: boolean; canRemove: boolean;
  onChange: (item: ManualItem) => void; onRemove: () => void;
}) {
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(!item.product);
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!searching || disabled) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(null);
      getProducts({ search: query.trim() || undefined, limit: 12, page: 1 }, token, controller.signal)
        .then((data) => { if (!controller.signal.aborted) setResults(data.products); })
        .catch((cause: unknown) => { if (!controller.signal.aborted) setError(manualOrderError(cause)); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, token, searching, disabled, retry]);

  function selectProduct(product: Product) {
    onChange({ ...item, product, variantSku: "", unitPrice: String(product.pricing) });
    setSearching(false);
  }
  const variant = item.product?.variants.find((entry) => entry.sku === item.variantSku);
  let subtotal: number | null = null;
  try {
    const value = moneyInPaise(item.unitPrice) * Number(item.quantity);
    if (Number.isSafeInteger(value) && Number.isSafeInteger(Number(item.quantity)) && Number(item.quantity) >= 1) subtotal = value / 100;
  } catch { /* Incomplete inputs show a placeholder until valid. */ }

  return <article className="rounded-lg border border-border p-4">
    <div className="mb-4 flex items-center justify-between gap-3"><h3 className="font-medium">Item {index + 1}</h3><Button type="button" variant="secondary" disabled={disabled || !canRemove} onClick={onRemove} aria-label={`Remove item ${index + 1}`}>Remove</Button></div>
    {item.product && <div className="mb-4 flex items-center gap-3"><Preview url={variant?.imageUrl || item.product.images[0]?.url} name={item.product.name} /><div className="min-w-0 flex-1"><p className="break-words font-medium">{item.product.name}</p><p className="text-xs text-muted">{variant ? `SKU: ${variant.sku}` : item.product.productId}</p></div><Button type="button" variant="secondary" disabled={disabled} onClick={() => { setSearching(!searching); setLoading(true); }}> {searching ? "Keep" : "Change"}</Button></div>}
    {searching && <div className="mb-4">
      <Input id={`product-search-${item.key}`} label="Search products" placeholder="Search by product name…" value={query} maxLength={200} disabled={disabled} onChange={(event) => { setQuery(event.target.value); setLoading(true); setResults([]); }} />
      <div className="mt-2 max-h-60 overflow-y-auto rounded-md border border-border" aria-busy={loading}>
        {loading ? <p role="status" className="p-3 text-sm text-muted">Searching products...</p> : error ? <div className="p-3"><p role="alert" className="text-sm text-danger">{error}</p><Button type="button" variant="secondary" className="mt-2" onClick={() => setRetry((value) => value + 1)}>Retry</Button></div> : results.length ? <ul className="divide-y divide-border">{results.map((product) => <li key={product._id}><button type="button" disabled={disabled} className="flex w-full items-center gap-3 p-3 text-left hover:bg-background focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50" onClick={() => selectProduct(product)}><Preview url={product.images[0]?.url} name={product.name} /><span className="min-w-0 flex-1"><span className="block break-words text-sm font-medium">{product.name}</span><span className="block text-xs text-muted">{product.productId}{product.variants.length ? ` · ${product.variants.length} variants` : ""}</span><span className="block text-xs text-muted">{product.variants.map((entry) => entry.sku).join(", ")}</span></span><span className="text-sm">{formatMoney(product.pricing)}</span></button></li>)}</ul> : <p role="status" className="p-3 text-sm text-muted">No products found. Try another search.</p>}
      </div><p className="mt-1.5 text-xs text-muted">Showing up to 12 matches. Refine your search to find a product.</p>
    </div>}
    {!!item.product?.variants.length && <label className="mb-4 block text-sm font-medium">Variant *<select required className={selectClass} value={item.variantSku} disabled={disabled} onChange={(event) => {
      const selected = item.product!.variants.find((entry) => entry.sku === event.target.value);
      onChange({ ...item, variantSku: event.target.value, unitPrice: String(selected?.price ?? item.product!.pricing) });
    }}><option value="">Select variant</option>{item.product.variants.map((entry) => <option key={entry.sku} value={entry.sku} disabled={!entry.isActive}>{entry.name} — {entry.sku}{!entry.isActive ? " (inactive)" : ""}</option>)}</select></label>}
    <div className="grid gap-3 sm:grid-cols-3">
      <Input id={`quantity-${item.key}`} label="Quantity *" type="number" min="1" step="1" required value={item.quantity} onChange={(event) => onChange({ ...item, quantity: event.target.value })} />
      <Input id={`price-${item.key}`} label="Unit price (₹) *" type="number" min="0" step="0.01" required value={item.unitPrice} onChange={(event) => onChange({ ...item, unitPrice: event.target.value })} />
      <div><p className="mb-1.5 text-sm font-medium">Subtotal</p><p className="py-2 font-semibold">{subtotal === null ? "—" : formatMoney(subtotal)}</p></div>
    </div>
  </article>;
}
