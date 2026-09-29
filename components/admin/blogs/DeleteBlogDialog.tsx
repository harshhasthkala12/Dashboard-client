"use client";

import { Button } from "@/components/ui/Button";

type DeleteBlogDialogProps = {
  title: string;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeleteBlogDialog({
  title,
  deleting,
  onCancel,
  onConfirm,
}: DeleteBlogDialogProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="delete-blog-title"
        className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl"
      >
        <h2 id="delete-blog-title" className="text-lg font-semibold">Delete blog?</h2>
        <p className="mt-2 text-sm text-muted">
          Are you sure you want to delete &quot;{title}&quot;? This action cannot be undone.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button type="button" variant="secondary" disabled={deleting} onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" disabled={deleting} onClick={onConfirm}>
            {deleting ? "Deleting..." : "Delete"}
          </Button>
        </div>
      </div>
    </div>
  );
}
