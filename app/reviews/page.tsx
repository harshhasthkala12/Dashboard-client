import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";
import { ReviewsManager } from "@/components/reviews/ReviewsManager";

export default function ReviewsPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Reviews">
        <ReviewsManager />
      </DashboardShell>
    </AuthBoundary>
  );
}
