import { BlogForm } from "@/components/admin/blogs/BlogForm";
import { AuthBoundary } from "@/components/auth/AuthBoundary";
import { DashboardShell } from "@/components/layout/DashboardShell";

export default function CreateBlogPage() {
  return (
    <AuthBoundary>
      <DashboardShell title="Create Blog">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">Create Blog</h1>
          <p className="mt-1 text-sm text-muted">Write, optimize, and publish a new article.</p>
        </div>
        <BlogForm />
      </DashboardShell>
    </AuthBoundary>
  );
}
