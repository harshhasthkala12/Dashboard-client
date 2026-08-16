"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { getCategoryCount } from "@/lib/api/categories";
import { useAppSelector } from "@/store/hooks";

export function CategoryStats() {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [count, setCount] = useState<number | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    getCategoryCount(token, controller.signal)
      .then((response) => setCount(response.count))
      .catch((requestError: unknown) => {
        if (
          !(
            requestError instanceof DOMException &&
            requestError.name === "AbortError"
          )
        ) {
          setError(true);
        }
      });
    return () => controller.abort();
  }, [token]);

  return (
    <Card>
      <p className="text-sm font-medium text-muted">Total Categories</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight">
        {error ? "—" : count ?? "..."}
      </p>
      <p className="mt-2 text-xs text-muted">
        {error ? "Unable to load" : "Product groups"}
      </p>
    </Card>
  );
}
