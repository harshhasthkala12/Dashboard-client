import { Card } from "@/components/ui/Card";
import type { BlogComment } from "@/lib/api/blogs";

export function BlogComments({ comments }: { comments: BlogComment[] }) {
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Comments</h2>
          <p className="mt-1 text-sm text-muted">Customer comments are read-only.</p>
        </div>
        <span className="rounded-full bg-background px-3 py-1 text-sm font-semibold">
          {comments.length}
        </span>
      </div>
      {comments.length ? (
        <div className="mt-5 space-y-3">
          {comments.map((item, index) => (
            <article key={`${item.name}-${item.number}-${index}`} className="rounded-lg border border-border p-4">
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-medium">{item.name}</p>
                <p className="text-sm text-muted">{item.number}</p>
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-muted">{item.comment}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="mt-5 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">
          No comments yet.
        </p>
      )}
    </Card>
  );
}
