"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { clearStoredAuth } from "@/lib/auth/storage";
import { getProductError, getProductStats, type ProductStats as ProductStatsData } from "@/lib/api/products";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";

export function ProductStats() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const [stats, setStats] = useState<ProductStatsData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getProductStats(token, controller.signal)
      .then(setStats)
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (getProductError(requestError)?.code === "UNAUTHORIZED") {
          clearStoredAuth();
          dispatch(clearCredentials());
          router.replace("/login");
          return;
        }
        setError(true);
      });
    return () => controller.abort();
  }, [dispatch, router, token]);

  if (error) {
    return (
      <Card className="sm:col-span-2">
        <p className="text-sm font-medium text-danger">
          Unable to load product statistics.
        </p>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <p className="text-sm font-medium text-muted">Total Products</p>
        <p className="mt-3 text-3xl font-semibold tracking-tight">
          {stats?.totalProducts ?? "..."}
        </p>
        <p className="mt-2 text-xs text-muted">Total products</p>
      </Card>
      <Card>
        <p className="text-sm font-medium text-muted">Active Products</p>
        <p className="mt-3 text-3xl font-semibold tracking-tight">
          {stats?.activeProducts ?? "..."}
        </p>
        <p className="mt-2 text-xs text-muted">Currently active</p>
      </Card>
    </>
  );
}
