import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ProductForm } from "@/components/products/ProductForm";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthBoundary>
      <DashboardShell title="Edit Product">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Edit Product</h1>
          <p className="mt-1 text-sm text-muted">Update product details and images.</p>
        </div>
        <ProductForm productMongoId={id} />
      </DashboardShell>
    </AuthBoundary>
  );
}
