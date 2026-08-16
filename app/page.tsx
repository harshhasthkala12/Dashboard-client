import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ProductStats } from "@/components/dashboard/ProductStats";
import { CategoryStats } from "@/components/dashboard/CategoryStats";
import { Card } from "@/components/ui/Card";

const summaryItems = [
  { label: "Orders", value: "—", helper: "All orders" },
];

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
            {summaryItems.map((item) => (
              <Card key={item.label}>
                <p className="text-sm font-medium text-muted">{item.label}</p>
                <p className="mt-3 text-3xl font-semibold tracking-tight">
                  {item.value}
                </p>
                <p className="mt-2 text-xs text-muted">{item.helper}</p>
              </Card>
            ))}
          </div>
        </section>
      </DashboardShell>
    </AuthBoundary>
  );
}
