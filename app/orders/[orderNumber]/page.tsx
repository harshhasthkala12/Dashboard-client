import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { OrderDetail } from "@/components/orders/OrderDetail";

export default async function OrderDetailPage({ params }: { params: Promise<{ orderNumber: string }> }) {
  const { orderNumber } = await params;
  return <AuthBoundary><DashboardShell title="Order Details"><OrderDetail orderNumber={orderNumber} /></DashboardShell></AuthBoundary>;
}
