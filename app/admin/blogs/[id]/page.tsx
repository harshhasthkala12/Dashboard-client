import { BlogForm } from "@/components/admin/blogs/BlogForm";
import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default async function EditBlogPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AuthBoundary>
      <DashboardShell title="Edit Blog">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Edit Blog</h1>
          <p className="mt-1 text-sm text-muted">Update article content, publishing, and SEO details.</p>
        </div>
        <BlogForm blogMongoId={id} />
      </DashboardShell>
    </AuthBoundary>
  );
}
