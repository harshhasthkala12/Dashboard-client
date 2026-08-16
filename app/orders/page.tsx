import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { OrdersList } from "@/components/orders/OrdersList";

export default function OrdersPage() {
  return <AuthBoundary><DashboardShell title="Orders"><div className="mb-6"><h1 className="text-2xl font-semibold tracking-tight">Orders</h1><p className="mt-1 text-sm text-muted">Search and review customer orders.</p></div><OrdersList /></DashboardShell></AuthBoundary>;
}
