import Link from "next/link";
import { Suspense } from "react";
import { HamperListTable } from "@/components/admin/hampers/HamperListTable";
import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function HampersPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Hampers">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Hampers</h1>
            <p className="mt-1 text-sm text-muted">Manage curated product hampers.</p>
          </div>
          <Link href="/admin/hampers/create" className="inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover">
            Add Hamper
          </Link>
        </div>
        <Suspense fallback={<div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">Loading hampers...</div>}>
          <HamperListTable />
        </Suspense>
      </DashboardShell>
    </AuthBoundary>
  );
}
