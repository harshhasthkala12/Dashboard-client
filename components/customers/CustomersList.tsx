"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  customerError,
  getCustomers,
  type Customer,
} from "@/lib/api/customers";
import { useAppSelector } from "@/store/hooks";
import { CustomerWishlistDialog } from "./CustomerWishlistDialog";

function customerInitials(name: string) {
  const initials = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return initials || "CU";
}

function formatJoinedDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
}

function CustomerAvatar({ customer }: { customer: Customer }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary"
    >
      {customerInitials(customer.name)}
    </span>
  );
}

function StatCard({
  label,
  value,
  failed,
}: {
  label: string;
  value: number | null;
  failed: boolean;
}) {
  return (
    <Card>
      <p className="text-sm font-medium text-muted">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight">
        {failed ? "—" : value ?? "..."}
      </p>
    </Card>
  );
}

export function CustomersList() {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setError(null);
      getCustomers(token, controller.signal)
        .then((response) => {
          if (!controller.signal.aborted) setCustomers(response);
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
  }, [retryCount, token]);

  const stats = useMemo(() => {
    if (!customers) return null;
    return customers.reduce(
      (totals, customer) => ({
        totalCustomers: totals.totalCustomers + 1,
        totalWishlistItems: totals.totalWishlistItems + customer.wishlistCount,
        customersWithWishlists:
          totals.customersWithWishlists + (customer.wishlistCount > 0 ? 1 : 0),
        totalOrders: totals.totalOrders + customer.ordersCount,
      }),
      {
        totalCustomers: 0,
        totalWishlistItems: 0,
        customersWithWishlists: 0,
        totalOrders: 0,
      },
    );
  }, [customers]);

  return (
    <>
      <section aria-label="Customer summary" className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Customers"
          value={stats?.totalCustomers ?? null}
          failed={Boolean(error)}
        />
        <StatCard
          label="Total Wishlist Items"
          value={stats?.totalWishlistItems ?? null}
          failed={Boolean(error)}
        />
        <StatCard
          label="Customers With Wishlists"
          value={stats?.customersWithWishlists ?? null}
          failed={Boolean(error)}
        />
        <StatCard
          label="Total Orders"
          value={stats?.totalOrders ?? null}
          failed={Boolean(error)}
        />
      </section>

      {error && !customers && (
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

      {!customers && !error && (
        <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">
          Loading customers...
        </div>
      )}

      {customers?.length === 0 && (
        <div className="rounded-lg border border-border bg-surface p-10 text-center">
          <p className="font-medium">No customers found.</p>
          <p className="mt-1 text-sm text-muted">
            Registered customers will appear here.
          </p>
        </div>
      )}

      {customers && customers.length > 0 && (
        <CustomerResults
          customers={customers}
          onViewWishlist={setSelectedCustomer}
        />
      )}

      {selectedCustomer && token && (
        <CustomerWishlistDialog
          customer={selectedCustomer}
          token={token}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
    </>
  );
}

function WishlistAction({
  customer,
  onViewWishlist,
}: {
  customer: Customer;
  onViewWishlist: (customer: Customer) => void;
}) {
  return (
    <Button
      type="button"
      variant="secondary"
      className="w-full px-3 sm:w-auto"
      onClick={() => onViewWishlist(customer)}
    >
      View Wishlist
    </Button>
  );
}

function CustomerResults({
  customers,
  onViewWishlist,
}: {
  customers: Customer[];
  onViewWishlist: (customer: Customer) => void;
}) {
  return (
    <>
      <div className="grid gap-3 md:hidden">
        {customers.map((customer) => (
          <article
            key={customer._id}
            className="rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex items-center gap-3">
              <CustomerAvatar customer={customer} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{customer.name}</p>
                <p className="truncate text-sm text-muted">{customer.phone}</p>
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Orders</dt>
                <dd className="mt-0.5 font-medium">{customer.ordersCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Wishlist</dt>
                <dd className="mt-0.5 font-medium">{customer.wishlistCount}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Joined</dt>
                <dd className="mt-0.5 font-medium">
                  {formatJoinedDate(customer.createdAt)}
                </dd>
              </div>
            </dl>
            <div className="mt-4 border-t border-border pt-3">
              <WishlistAction
                customer={customer}
                onViewWishlist={onViewWishlist}
              />
            </div>
          </article>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted">
            <tr>
              {[
                "Customer",
                "Phone",
                "Orders",
                "Wishlist",
                "Joined",
                "Actions",
              ].map((heading) => (
                <th key={heading} className="px-4 py-3 font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr
                key={customer._id}
                className="border-b border-border last:border-0"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <CustomerAvatar customer={customer} />
                    <p className="max-w-56 truncate font-medium">
                      {customer.name}
                    </p>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">
                  {customer.phone}
                </td>
                <td className="px-4 py-3 font-medium">
                  {customer.ordersCount}
                </td>
                <td className="px-4 py-3 font-medium">
                  {customer.wishlistCount}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">
                  {formatJoinedDate(customer.createdAt)}
                </td>
                <td className="px-4 py-3">
                  <WishlistAction
                    customer={customer}
                    onViewWishlist={onViewWishlist}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-muted">
        {customers.length} {customers.length === 1 ? "customer" : "customers"}
      </p>
    </>
  );
}
