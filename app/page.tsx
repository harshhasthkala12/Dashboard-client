import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ProductStats } from "@/components/dashboard/ProductStats";
import { CategoryStats } from "@/components/dashboard/CategoryStats";
import { OrderStats } from "@/components/dashboard/OrderStats";

export default function HomePage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Dashboard">
        <section aria-labelledby="dashboard-heading">
          <div className="mb-6">
            <h1
              id="dashboard-heading"
              className="text-2xl font-semibold tracking-tight text-foreground"
            >
              Dashboard
            </h1>
            <p className="mt-1 text-sm text-muted">
              A quick overview of your store administration.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <ProductStats />
            <CategoryStats />
            <OrderStats />
          </div>
        </section>
      </DashboardShell>
    </AuthBoundary>
  );
}
