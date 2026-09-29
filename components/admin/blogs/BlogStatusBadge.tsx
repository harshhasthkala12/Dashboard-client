import type { BlogStatus } from "@/lib/api/blogs";

export function BlogStatusBadge({ status }: { status: BlogStatus }) {
  const styles =
    status === "published"
      ? "bg-green-50 text-success"
      : "bg-amber-50 text-warning";

  return (
    <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ${styles}`}>
      {status}
    </span>
  );
}
