import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { CustomersList } from "@/components/customers/CustomersList";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function CustomersPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Customers">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Customers</h1>
          <p className="mt-1 text-sm text-muted">
            Review registered customers and their saved products.
          </p>
        </div>
        <CustomersList />
      </DashboardShell>
    </AuthBoundary>
  );
}
