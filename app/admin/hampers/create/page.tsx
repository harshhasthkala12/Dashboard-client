import { HamperForm } from "@/components/admin/hampers/HamperForm";
import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function CreateHamperPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Add Hamper">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Add Hamper</h1>
          <p className="mt-1 text-sm text-muted">Create a curated hamper from existing products.</p>
        </div>
        <HamperForm />
      </DashboardShell>
    </AuthBoundary>
  );
}
