"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  customerError,
  getCustomerWishlist,
  type Customer,
  type CustomerWishlist,
  type WishlistProduct,
} from "@/lib/api/customers";

type CustomerWishlistDialogProps = {
  customer: Customer;
  token: string;
  onClose: () => void;
};

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

function ProductImage({ product }: { product: WishlistProduct }) {
  const image = [...product.images].sort(
    (first, second) => first.position - second.position,
  )[0];

  return image ? (
    <Image
      unoptimized
      src={image.url}
      alt={image.altText || product.name}
      width={64}
      height={64}
      className="size-16 shrink-0 rounded-md border border-border object-cover"
    />
  ) : (
    <div className="flex size-16 shrink-0 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">
      No image
    </div>
  );
}

function WishlistProductCard({ product }: { product: WishlistProduct }) {
  return (
    <li className="rounded-lg border border-border p-4">
      <div className="flex gap-3">
        <ProductImage product={product} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words font-medium">{product.name}</p>
              <p className="mt-0.5 text-xs text-muted">{product.productId}</p>
            </div>
            <span className="rounded-full bg-background px-2 py-1 text-xs font-medium capitalize text-muted">
              {product.status}
            </span>
          </div>
          <p className="mt-2 font-semibold">{formatPrice(product.pricing)}</p>
          <p className="mt-1 text-xs text-muted">
            {product.isAvailable ? "Available" : "Unavailable"}
            {product.isFeatured ? " · Featured" : ""}
          </p>
        </div>
      </div>
    </li>
  );
}

export function CustomerWishlistDialog({
  customer,
  token,
  onClose,
}: CustomerWishlistDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [data, setData] = useState<CustomerWishlist | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current!;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";

    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setData(null);
      setError(null);
      getCustomerWishlist(customer._id, token, controller.signal)
        .then((response) => {
          if (!controller.signal.aborted) setData(response);
        })
        .catch((requestError: unknown) => {
          if (
            requestError instanceof DOMException &&
            requestError.name === "AbortError"
          ) {
            return;
          }
          setError(customerError(requestError));
        });
    });
    return () => controller.abort();
  }, [customer._id, retryCount, token]);

  const displayedCustomer = data?.customer ?? customer;
  const wishlistCount = data?.products.length ?? customer.wishlistCount;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-auto h-dvh max-h-dvh w-full max-w-none overflow-y-auto bg-surface p-5 text-foreground backdrop:bg-black/40 sm:h-auto sm:max-h-[92dvh] sm:w-[calc(100%_-_2rem)] sm:max-w-2xl sm:rounded-lg sm:border sm:border-border sm:p-6 sm:shadow-xl"
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 id={titleId} className="text-lg font-semibold">
            {displayedCustomer.name}&apos;s Wishlist
          </h2>
          <p className="mt-1 text-sm text-muted">{displayedCustomer.phone}</p>
          <p className="mt-1 text-xs text-muted">
            {wishlistCount} wishlist {wishlistCount === 1 ? "item" : "items"}
          </p>
        </div>
        <Button type="button" variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>

      {!data && !error && (
        <div
          role="status"
          className="rounded-lg border border-border bg-background p-8 text-center text-sm text-muted"
        >
          Loading wishlist...
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-danger"
        >
          <p>{error}</p>
          <Button
            type="button"
            variant="secondary"
            className="mt-3"
            onClick={() => setRetryCount((count) => count + 1)}
          >
            Retry
          </Button>
        </div>
      )}

      {data && data.products.length > 0 && (
        <ul className="space-y-3">
          {data.products.map((product) => (
            <WishlistProductCard key={product._id} product={product} />
          ))}
        </ul>
      )}

      {data && data.products.length === 0 && (
        <div className="rounded-lg border border-border bg-background p-8 text-center">
          <p className="font-medium">This wishlist is empty.</p>
          <p className="mt-1 text-sm text-muted">
            This customer has not saved any products yet.
          </p>
        </div>
      )}
    </dialog>
  );
}
