import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { CategoryForm } from "@/components/categories/CategoryForm";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AuthBoundary>
      <DashboardShell title="Edit Category">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">
            Edit Category
          </h1>
          <p className="mt-1 text-sm text-muted">
            Update category details and organization.
          </p>
        </div>
        <CategoryForm categoryId={id} />
      </DashboardShell>
    </AuthBoundary>
  );
}
