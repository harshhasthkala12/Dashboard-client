"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  type Category,
  type CategoryPayload,
} from "@/lib/api/categories";
import { ApiError } from "@/lib/api/client";
import { useAppSelector } from "@/store/hooks";

const fieldClass =
  "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted";

function getBackendMessage(error: ApiError) {
  const data = error.data as { message?: string | string[] } | string | null;
  if (typeof data === "string") return data;
  if (Array.isArray(data?.message)) return data.message.join(" ");
  return typeof data?.message === "string" ? data.message : null;
}

function getSubmitError(error: unknown) {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please try again.";
  }
  if (error.status === 400) {
    return getBackendMessage(error) ?? "Please review the category data.";
  }
  if (error.status === 404) return "Category not found.";
  if (error.status === 409) {
    return getBackendMessage(error) ?? "Category slug already exists.";
  }
  if (error.status === 401) {
    return "Your session is no longer authorized. Please sign in again.";
  }
  return "Something went wrong. Please try again.";
}

export function CategoryForm({ categoryId }: { categoryId?: string }) {
  const router = useRouter();
  const token = useAppSelector((state) => state.auth.accessToken);
  const isEdit = Boolean(categoryId);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [image, setImage] = useState<Category["image"]>(null);
  const [productCount, setProductCount] = useState(0);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [parent, setParent] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoKeywords, setSeoKeywords] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();

    getCategories(token, controller.signal)
      .then((items) => {
        setCategories(items);
        setCategoriesLoading(false);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setCategoriesError(true);
          setCategoriesLoading(false);
        }
      });

    if (categoryId) {
      getCategory(categoryId, token, controller.signal)
        .then((category) => {
          setImage(category.image);
          setProductCount(category.productCount);
          setName(category.name);
          setSlug(category.slug);
          setDescription(category.description ?? "");
          setParent(category.parent ?? "");
          setIsActive(category.isActive);
          setSeoTitle(category.seo?.title ?? "");
          setSeoDescription(category.seo?.description ?? "");
          setSeoKeywords(category.seo?.keywords?.join(", ") ?? "");
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") {
            return;
          }
          setLoadError(
            error instanceof ApiError && error.status === 404
              ? "Category not found."
              : "Unable to load category.",
          );
          setLoading(false);
        });
    }

    return () => controller.abort();
  }, [categoryId, token]);

  function validate() {
    if (!name.trim() || !slug.trim()) {
      return "Category name and slug are required.";
    }
    if (categoriesError) {
      return "Categories must load before hierarchy changes can be saved.";
    }
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submitting) return;
    const validationError = validate();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    const parentCategory = parent
      ? categories.find((category) => category._id === parent)
      : undefined;
    if (parent && !parentCategory) {
      setFormError("The selected parent category could not be found.");
      return;
    }

    const payload: CategoryPayload = {
      name: name.trim(),
      slug: slug.trim().toLowerCase(),
      ...(description.trim() ? { description: description.trim() } : {}),
      seo: {
        ...(seoTitle.trim() ? { title: seoTitle.trim() } : {}),
        ...(seoDescription.trim()
          ? { description: seoDescription.trim() }
          : {}),
        keywords: seoKeywords
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean),
      },
      parent: parent || null,
      ancestors: parentCategory
        ? [...(parentCategory.ancestors ?? []), parentCategory._id]
        : [],
      level: parentCategory ? parentCategory.level + 1 : 0,
      isActive,
    };

    setSubmitting(true);
    setFormError(null);
    try {
      if (isEdit && categoryId) {
        await updateCategory(categoryId, payload, token);
      } else {
        await createCategory(payload, token);
      }
      router.replace("/categories");
    } catch (error) {
      setFormError(getSubmitError(error));
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <Card className="text-center text-sm text-muted">
        Loading category...
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card className="text-center">
        <p className="text-sm font-medium text-danger">{loadError}</p>
        <Link
          href="/categories"
          className="mt-4 inline-block text-sm font-medium text-primary hover:underline"
        >
          Back to categories
        </Link>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {formError && (
        <p
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger"
        >
          {formError}
        </p>
      )}

      {isEdit && (
        <Card>
          <h2 className="text-lg font-semibold">Category Image</h2>
          <p className="mt-1 text-sm text-muted">
            This image is managed automatically from the category&apos;s first
            product image.
          </p>
          <div className="mt-4">
            {image?.url ? (
              <Image
                unoptimized
                src={image.url}
                alt={name}
                width={160}
                height={120}
                className="h-28 w-40 rounded-md border border-border object-cover"
              />
            ) : (
              <div className="flex h-28 w-40 items-center justify-center rounded-md border border-border bg-background text-sm text-muted">
                No image
              </div>
            )}
          </div>
          <div className="mt-4 border-t border-border pt-4">
            <p className="text-sm text-muted">Products in this category</p>
            <p className="mt-1 text-2xl font-semibold">{productCount}</p>
          </div>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold">Category Details</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Input
            id="category-name"
            label="Name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            id="category-slug"
            label="Slug"
            required
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
          />
        </div>
        <div className="mt-4">
          <label
            htmlFor="category-description"
            className="mb-1.5 block text-sm font-medium"
          >
            Description
          </label>
          <textarea
            id="category-description"
            rows={4}
            className={fieldClass}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Hierarchy</h2>
        <div className="mt-5 max-w-xl">
          <div>
            <label
              htmlFor="category-parent"
              className="mb-1.5 block text-sm font-medium"
            >
              Parent Category
            </label>
            <select
              id="category-parent"
              disabled={categoriesLoading || categoriesError}
              className={fieldClass}
              value={parent}
              onChange={(event) => setParent(event.target.value)}
            >
              <option value="">
                {categoriesLoading ? "Loading categories..." : "No parent"}
              </option>
              {categories
                .filter(
                  (category) =>
                    category._id !== categoryId &&
                    !category.ancestors?.includes(categoryId ?? ""),
                )
                .map((category) => (
                  <option key={category._id} value={category._id}>
                    {category.name}
                  </option>
                ))}
            </select>
            {categoriesError && (
              <p className="mt-1.5 text-xs text-danger">
                Unable to load parent categories. Reload to try again.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">SEO</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Input
            id="category-seo-title"
            label="SEO Title"
            value={seoTitle}
            onChange={(event) => setSeoTitle(event.target.value)}
          />
          <Input
            id="category-seo-keywords"
            label="SEO Keywords"
            helperText="Separate keywords with commas."
            value={seoKeywords}
            onChange={(event) => setSeoKeywords(event.target.value)}
          />
        </div>
        <div className="mt-4">
          <label
            htmlFor="category-seo-description"
            className="mb-1.5 block text-sm font-medium"
          >
            SEO Description
          </label>
          <textarea
            id="category-seo-description"
            rows={3}
            className={fieldClass}
            value={seoDescription}
            onChange={(event) => setSeoDescription(event.target.value)}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Publishing</h2>
        <label className="mt-5 flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
          Active
        </label>
      </Card>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t border-border bg-background/95 py-4">
        <Link
          href="/categories"
          className="inline-flex min-h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold"
        >
          Cancel
        </Link>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? "Saving..."
            : isEdit
              ? "Save Changes"
              : "Create Category"}
        </Button>
      </div>
    </form>
  );
}
