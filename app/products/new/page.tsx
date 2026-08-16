import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ProductForm } from "@/components/products/ProductForm";

export default function NewProductPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Add Product">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Add Product</h1>
          <p className="mt-1 text-sm text-muted">Create a new store product.</p>
        </div>
        <ProductForm />
      </DashboardShell>
    </AuthBoundary>
  );
}
