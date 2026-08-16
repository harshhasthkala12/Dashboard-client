import Link from "next/link";
import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { CategoryList } from "@/components/categories/CategoryList";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function CategoriesPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Categories">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
            <p className="mt-1 text-sm text-muted">
              Organize the categories used by your products.
            </p>
          </div>
          <Link
            href="/categories/new"
            className="inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Create Category
          </Link>
        </div>
        <CategoryList />
      </DashboardShell>
    </AuthBoundary>
  );
}
