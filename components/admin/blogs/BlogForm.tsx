"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  createBlog,
  deleteBlog,
  getBlog,
  getBlogRequestError,
  updateBlog,
  type Blog,
  type BlogImage,
  type BlogSEO,
  type BlogStatus,
  type CreateBlogPayload,
} from "@/lib/api/blogs";
import { deleteProductImage, uploadProductImages } from "@/lib/api/products";
import { clearStoredAuth } from "@/lib/auth/storage";
import { generateProductId, getFirebaseImagePath } from "@/lib/utils/product-id";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";
import { BlogComments } from "./BlogComments";
import { BlogImageUpload, type PendingBlogImage } from "./BlogImageUpload";
import { BlogRichTextEditor } from "./BlogRichTextEditor";
import { BlogSeoSection } from "./BlogSeoSection";
import { BlogStatusBadge } from "./BlogStatusBadge";
import { BlogTagInput } from "./BlogTagInput";
import { DeleteBlogDialog } from "./DeleteBlogDialog";

const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <Card>
      <div className="mb-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">{children}</label>;
}

function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toLocalDateTime(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localTime.toISOString().slice(0, 16);
}

function contentHasValue(value: string) {
  const text = value
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/gi, " ")
    .trim();
  return Boolean(text || /<img\b/i.test(value));
}

function getSaveError(error: unknown) {
  const kind = getBlogRequestError(error);
  if (kind === "validation") return "Some blog details are invalid. Review the required fields and try again.";
  if (kind === "conflict") return "A blog with this slug already exists.";
  if (kind === "not-found") return "This blog no longer exists.";
  if (kind === "unauthorized") return "Your session is no longer authorized. Please sign in again.";
  return "Unable to save the blog. Please try again.";
}

export function BlogForm({ blogMongoId }: { blogMongoId?: string }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const isEdit = Boolean(blogMongoId);
  const imageOwnerIdRef = useRef<string | null>(null);
  const [blog, setBlog] = useState<Blog | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [author, setAuthor] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [coverImage, setCoverImage] = useState<BlogImage | null>(null);
  const [initialCoverUrl, setInitialCoverUrl] = useState<string | null>(null);
  const [pendingCover, setPendingCover] = useState<PendingBlogImage | null>(null);
  const [coverAltText, setCoverAltText] = useState("");
  const [status, setStatus] = useState<BlogStatus>("draft");
  const [publishedAt, setPublishedAt] = useState("");
  const [seo, setSeo] = useState<BlogSEO>({ metaTitle: "", metaDescription: "", keywords: [] });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const signOut = useCallback(() => {
    clearStoredAuth();
    dispatch(clearCredentials());
    router.replace("/login");
  }, [dispatch, router]);

  useEffect(() => {
    if (!blogMongoId || !token) return;
    const controller = new AbortController();
    getBlog(blogMongoId, token, controller.signal)
      .then((loadedBlog) => {
        setBlog(loadedBlog);
        setTitle(loadedBlog.title);
        setSlug(loadedBlog.slug);
        setSlugEdited(true);
        setAuthor(loadedBlog.author);
        setExcerpt(loadedBlog.excerpt);
        setContent(loadedBlog.content);
        setTags(loadedBlog.tags ?? []);
        setCoverImage(loadedBlog.coverImage);
        setInitialCoverUrl(loadedBlog.coverImage.url);
        setCoverAltText(loadedBlog.coverImage.altText ?? "");
        setStatus(loadedBlog.status);
        setPublishedAt(toLocalDateTime(loadedBlog.publishedAt));
        setSeo({
          metaTitle: loadedBlog.seo.metaTitle,
          metaDescription: loadedBlog.seo.metaDescription,
          keywords: loadedBlog.seo.keywords ?? [],
        });
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        const kind = getBlogRequestError(error);
        if (kind === "unauthorized") {
          signOut();
          return;
        }
        setLoadError(kind === "not-found" ? "Blog not found." : "Unable to load blog.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [blogMongoId, reloadCount, signOut, token]);

  function getImageOwnerId() {
    if (!imageOwnerIdRef.current) imageOwnerIdRef.current = generateProductId();
    return imageOwnerIdRef.current;
  }

  async function uploadArticleImage(file: File) {
    if (!token) throw new Error("Authentication required");
    try {
      const response = await uploadProductImages(getImageOwnerId(), [file], token);
      const uploaded = response.images[0];
      if (!uploaded) throw new Error("Image upload returned no image");
      return uploaded.url;
    } catch (error) {
      if (getBlogRequestError(error) === "unauthorized") signOut();
      throw error;
    }
  }

  function validate() {
    if (!title.trim()) return "Title is required.";
    if (!slug.trim()) return "A valid slug is required.";
    if (!author.trim()) return "Author is required.";
    if (!excerpt.trim()) return "Excerpt is required.";
    if (!contentHasValue(content)) return "Article content is required.";
    if (!coverImage?.url && !pendingCover) return "A cover image is required.";
    if (!seo.metaTitle.trim() || !seo.metaDescription.trim()) return "Meta title and meta description are required.";
    if (publishedAt && Number.isNaN(new Date(publishedAt).getTime())) return "Enter a valid publication date.";
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submitting) return;
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const intent: BlogStatus = submitter?.value === "published" ? "published" : "draft";
    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    setStatus(intent);
    let nextCover = coverImage;
    try {
      if (pendingCover) {
        setSubmitStage("Uploading cover image...");
        const uploaded = await uploadProductImages(getImageOwnerId(), [pendingCover.file], token);
        const firstImage = uploaded.images[0];
        if (!firstImage) throw new Error("Cover image upload returned no image");
        nextCover = { url: firstImage.url, altText: coverAltText.trim() };
        setCoverImage(nextCover);
        setPendingCover(null);
      }
      if (!nextCover?.url) throw new Error("A cover image is required");

      const publicationDate = intent === "published"
        ? new Date(publishedAt || Date.now()).toISOString()
        : undefined;
      if (intent === "published" && !publishedAt) setPublishedAt(toLocalDateTime(publicationDate));

      const payload: CreateBlogPayload = {
        title: title.trim(),
        slug: slugify(slug),
        excerpt: excerpt.trim(),
        content: content.trim(),
        coverImage: {
          url: nextCover.url,
          altText: coverAltText.trim(),
        },
        author: author.trim(),
        tags,
        status: intent,
        seo: {
          metaTitle: seo.metaTitle.trim(),
          metaDescription: seo.metaDescription.trim(),
          keywords: seo.keywords,
        },
        ...(publicationDate ? { publishedAt: publicationDate } : {}),
      };

      setSubmitStage(isEdit ? "Updating blog..." : "Creating blog...");
      if (isEdit && blogMongoId) await updateBlog(blogMongoId, payload, token);
      else await createBlog(payload, token);

      if (isEdit && initialCoverUrl && initialCoverUrl !== nextCover.url) {
        const oldPath = getFirebaseImagePath(initialCoverUrl);
        if (oldPath) {
          setSubmitStage("Removing replaced cover image...");
          try {
            await deleteProductImage(oldPath, token);
          } catch {
            // The blog already points at the new image; an old-image cleanup failure is non-blocking.
          }
        }
      }

      sessionStorage.setItem("blog-success-message", isEdit ? "Blog updated successfully." : "Blog created successfully.");
      router.replace("/admin/blogs");
    } catch (error) {
      if (getBlogRequestError(error) === "unauthorized") signOut();
      setFormError(getSaveError(error));
      setSubmitting(false);
      setSubmitStage(null);
    }
  }

  async function confirmDelete() {
    if (!token || !blogMongoId || deleting) return;
    setDeleting(true);
    setFormError(null);
    try {
      await deleteBlog(blogMongoId, token);
      sessionStorage.setItem("blog-success-message", "Blog deleted successfully.");
      router.replace("/admin/blogs");
    } catch (error) {
      const kind = getBlogRequestError(error);
      if (kind === "unauthorized") signOut();
      else setFormError(kind === "not-found" ? "This blog no longer exists." : "Unable to delete the blog. Please try again.");
      setDeleting(false);
      setShowDelete(false);
    }
  }

  if (loading) return <Card className="text-center text-sm text-muted">Loading blog...</Card>;
  if (loadError) {
    return (
      <Card className="text-center">
        <p className="text-sm font-medium text-danger">{loadError}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              setLoading(true);
              setLoadError(null);
              setReloadCount((count) => count + 1);
            }}
          >
            Retry
          </Button>
          <Link href="/admin/blogs" className="inline-flex min-h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold">Back to blogs</Link>
        </div>
      </Card>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
        {formError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{formError}</p>}
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-5">
            <Section title="Basic Information">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="blog-title"
                  label="Title"
                  required
                  disabled={submitting}
                  value={title}
                  onChange={(event) => {
                    const nextTitle = event.target.value;
                    setTitle(nextTitle);
                    if (!slugEdited) setSlug(slugify(nextTitle));
                  }}
                />
                <Input
                  id="blog-slug"
                  label="Slug"
                  required
                  helperText="Used in the blog URL. You can edit the generated value."
                  disabled={submitting}
                  value={slug}
                  onChange={(event) => {
                    setSlug(event.target.value);
                    setSlugEdited(true);
                  }}
                  onBlur={() => setSlug((value) => slugify(value))}
                />
              </div>
              <div className="mt-4 max-w-xl">
                <Input id="blog-author" label="Author" required disabled={submitting} value={author} onChange={(event) => setAuthor(event.target.value)} />
              </div>
              <div className="mt-4">
                <FieldLabel htmlFor="blog-excerpt">Excerpt</FieldLabel>
                <textarea id="blog-excerpt" required rows={4} disabled={submitting} className={fieldClass} value={excerpt} onChange={(event) => setExcerpt(event.target.value)} />
                <p className="mt-1.5 text-xs text-muted">Short summary shown on blog cards and used as useful SEO and content context.</p>
              </div>
              <div className="mt-4">
                <BlogTagInput id="blog-tags" label="Tags" value={tags} disabled={submitting} helperText="Press Enter or comma to add a tag. Duplicate tags are ignored." onChange={setTags} />
              </div>
            </Section>

            <Section title="Cover Image" description="Uses the existing dashboard image uploader. JPG, PNG, GIF, or WEBP; maximum 10 MB.">
              <BlogImageUpload
                title={title}
                image={coverImage}
                pendingImage={pendingCover}
                altText={coverAltText}
                disabled={submitting}
                onPendingImageChange={setPendingCover}
                onAltTextChange={setCoverAltText}
              />
            </Section>

            <Section title="Article Content" description="Structure the article with headings, lists, links, quotes, and images.">
              <BlogRichTextEditor value={content} disabled={submitting} onChange={setContent} onImageUpload={uploadArticleImage} />
            </Section>

            <Section title="SEO" description="Control how the article is described in search results.">
              <BlogSeoSection value={seo} title={title} excerpt={excerpt} slug={slug} disabled={submitting} onChange={setSeo} />
            </Section>

            {isEdit && <BlogComments comments={blog?.comments ?? []} />}
          </div>

          <aside className="space-y-5 lg:sticky lg:top-24">
            <Section title="Publishing">
              <FieldLabel htmlFor="blog-status">Status</FieldLabel>
              <select id="blog-status" disabled={submitting} className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value as BlogStatus)}>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
              {status === "published" && (
                <div className="mt-4">
                  <FieldLabel htmlFor="blog-published-at">Published At</FieldLabel>
                  <input id="blog-published-at" type="datetime-local" disabled={submitting} className={fieldClass} value={publishedAt} onChange={(event) => setPublishedAt(event.target.value)} />
                  <p className="mt-1.5 text-xs text-muted">Leave blank to use the time you publish.</p>
                </div>
              )}
              <div className="mt-5 rounded-lg bg-background p-4">
                <p className="text-xs text-muted">Current status</p>
                <div className="mt-2"><BlogStatusBadge status={status} /></div>
              </div>
            </Section>

            {isEdit && (
              <Section title="Engagement">
                <p className="text-sm text-muted">Likes</p>
                <p className="mt-1 text-3xl font-semibold">{blog?.likes ?? 0}</p>
                <p className="mt-2 text-xs text-muted">Engagement data is read-only.</p>
              </Section>
            )}

            {isEdit && (
              <Card>
                <h2 className="text-lg font-semibold">Delete Blog</h2>
                <p className="mt-1 text-sm text-muted">Permanently remove this article.</p>
                <Button type="button" className="mt-4 w-full" disabled={submitting} onClick={() => setShowDelete(true)}>Delete Blog</Button>
              </Card>
            )}
          </aside>
        </div>

        <div className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-border bg-background/95 py-4 sm:flex-row sm:items-center sm:justify-end">
          <Link href="/admin/blogs" className="inline-flex min-h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-semibold">Cancel</Link>
          <Button type="submit" name="intent" value="draft" variant="secondary" disabled={submitting}>
            {submitting && status === "draft" ? submitStage ?? "Saving..." : "Save Draft"}
          </Button>
          <Button type="submit" name="intent" value="published" disabled={submitting}>
            {submitting && status === "published" ? submitStage ?? "Publishing..." : "Publish"}
          </Button>
        </div>
      </form>

      {showDelete && (
        <DeleteBlogDialog title={title} deleting={deleting} onCancel={() => setShowDelete(false)} onConfirm={confirmDelete} />
      )}
    </>
  );
}
