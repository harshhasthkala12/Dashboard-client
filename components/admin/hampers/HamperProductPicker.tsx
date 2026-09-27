"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { searchProducts } from "@/lib/api/hampers";
import { getProductError, type Product } from "@/lib/api/products";
import { useAppSelector } from "@/store/hooks";

const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

type HamperProductPickerProps = {
  disabled?: boolean;
  onSelect: (product: Product) => void;
  onUnauthorized: () => void;
};

function getPrimaryImage(product: Product) {
  return [...product.images].sort((a, b) => a.position - b.position)[0];
}

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export function HamperProductPicker({
  disabled = false,
  onSelect,
  onUnauthorized,
}: HamperProductPickerProps) {
  const token = useAppSelector((state) => state.auth.accessToken);
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  useEffect(() => {
    const normalized = query.trim();
    if (!token || normalized.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      searchProducts(normalized, token, controller.signal)
        .then((products) => {
          setResults(products);
          setOpen(true);
        })
        .catch((requestError: unknown) => {
          if (requestError instanceof DOMException && requestError.name === "AbortError") return;
          if (getProductError(requestError)?.code === "UNAUTHORIZED") {
            onUnauthorized();
            return;
          }
          setResults([]);
          setError("Unable to search products.");
          setOpen(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [onUnauthorized, query, token]);

  function selectProduct(product: Product) {
    onSelect(product);
    setQuery("");
    setResults([]);
    setOpen(false);
  }

  const showDropdown = open && query.trim().length >= 2;

  return (
    <div ref={rootRef} className="relative">
      <label htmlFor="hamper-product-search" className="mb-1.5 block text-sm font-medium">
        Add products
      </label>
      <input
        id="hamper-product-search"
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded={showDropdown}
        autoComplete="off"
        disabled={disabled}
        placeholder="Search by product name or ID..."
        className={fieldClass}
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          const nextQuery = event.target.value;
          setQuery(nextQuery);
          if (nextQuery.trim().length < 2) {
            setResults([]);
            setLoading(false);
            setError(null);
          }
          setOpen(true);
        }}
      />
      <p className="mt-1.5 text-xs text-muted">Enter at least 2 characters. Selecting a result adds it immediately.</p>

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-2 max-h-80 w-full overflow-y-auto rounded-lg border border-border bg-surface shadow-lg"
        >
          {loading ? (
            <p className="p-4 text-sm text-muted">Searching products...</p>
          ) : error ? (
            <p role="alert" className="p-4 text-sm text-danger">{error}</p>
          ) : results.length === 0 ? (
            <p className="p-4 text-sm text-muted">No available active products found.</p>
          ) : (
            results.map((product) => {
              const image = getPrimaryImage(product);
              const sku = product.variants[0]?.sku;
              return (
                <button
                  key={product._id}
                  type="button"
                  role="option"
                  aria-selected="false"
                  className="flex w-full items-center gap-3 border-b border-border px-3 py-3 text-left last:border-0 hover:bg-background focus:bg-background focus:outline-none"
                  onClick={() => selectProduct(product)}
                >
                  {image ? (
                    <Image unoptimized src={image.url} alt="" width={48} height={48} className="size-12 shrink-0 rounded-md border border-border object-cover" />
                  ) : (
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[9px] text-muted">No image</div>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{product.name}</span>
                    <span className="mt-0.5 block truncate text-xs text-muted">SKU: {sku || "Not set"}</span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold">{formatPrice(product.pricing)}</span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
