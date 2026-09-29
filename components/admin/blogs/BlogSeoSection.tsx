"use client";

import { Input } from "@/components/ui/Input";
import type { BlogSEO } from "@/lib/api/blogs";
import { BlogTagInput } from "./BlogTagInput";

type BlogSeoSectionProps = {
  value: BlogSEO;
  title: string;
  excerpt: string;
  slug: string;
  disabled?: boolean;
  onChange: (value: BlogSEO) => void;
};

const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

export function BlogSeoSection({ value, title, excerpt, slug, disabled = false, onChange }: BlogSeoSectionProps) {
  const previewTitle = value.metaTitle.trim() || title.trim() || "Blog title";
  const previewDescription = value.metaDescription.trim() || excerpt.trim() || "Your article description will appear here.";
  const previewSlug = slug.trim() || "article-slug";

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          id="blog-meta-title"
          label="Meta Title"
          required
          disabled={disabled}
          value={value.metaTitle}
          onChange={(event) => onChange({ ...value, metaTitle: event.target.value })}
        />
        <BlogTagInput
          id="blog-seo-keywords"
          label="Keywords"
          value={value.keywords}
          disabled={disabled}
          helperText="Press Enter or comma to add a keyword."
          onChange={(keywords) => onChange({ ...value, keywords })}
        />
      </div>
      <div className="mt-4">
        <label htmlFor="blog-meta-description" className="mb-1.5 block text-sm font-medium">Meta Description</label>
        <textarea
          id="blog-meta-description"
          required
          rows={3}
          disabled={disabled}
          className={fieldClass}
          value={value.metaDescription}
          onChange={(event) => onChange({ ...value, metaDescription: event.target.value })}
        />
      </div>
      <div className="mt-5 rounded-lg border border-border bg-background p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">Search preview</p>
        <p className="mt-3 truncate text-sm text-success">harshhasthkala.com/blog/{previewSlug}</p>
        <p className="mt-1 text-lg font-medium text-blue-700">{previewTitle}</p>
        <p className="mt-1 line-clamp-2 text-sm leading-5 text-muted">{previewDescription}</p>
      </div>
    </>
  );
}
