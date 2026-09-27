import { HamperForm } from "@/components/admin/hampers/HamperForm";
import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default async function EditHamperPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthBoundary>
      <DashboardShell title="Edit Hamper">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Edit Hamper</h1>
          <p className="mt-1 text-sm text-muted">Update hamper details, products, and images.</p>
        </div>
        <HamperForm hamperMongoId={id} />
      </DashboardShell>
    </AuthBoundary>
  );
}
