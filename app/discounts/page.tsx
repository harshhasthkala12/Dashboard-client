import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { DiscountsList } from "@/components/discounts/DiscountsList";

export default function DiscountsPage() {
  return <AuthBoundary><DashboardShell title="Discounts"><DiscountsList /></DashboardShell></AuthBoundary>;
}
