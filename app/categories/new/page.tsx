import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { CategoryForm } from "@/components/categories/CategoryForm";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function NewCategoryPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Create Category">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">
            Create Category
          </h1>
          <p className="mt-1 text-sm text-muted">
            Add a category for organizing products.
          </p>
        </div>
        <CategoryForm />
      </DashboardShell>
    </AuthBoundary>
  );
}
