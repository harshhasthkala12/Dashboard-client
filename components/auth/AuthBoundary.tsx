"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { logAuth, newAuthAction } from "@/lib/auth/trace";
import { useAppSelector } from "@/store/hooks";
import { useAuthInitialization } from "./AuthSessionProvider";

export function AuthBoundary({ children }: { children: ReactNode }) {
  const router = useRouter();
  const initializationStatus = useAuthInitialization();
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  useEffect(() => {
    if (initializationStatus !== "ready") return;
    logAuth(isAuthenticated ? "auth.route.allowed" : "auth.route.denied", newAuthAction(), { stage: "protected" });
    if (!isAuthenticated) router.replace("/login");
  }, [initializationStatus, isAuthenticated, router]);

  if (initializationStatus !== "ready" || !isAuthenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background p-6">
        <p className="text-sm text-muted">Checking session...</p>
      </main>
    );
  }

  return children;
}
