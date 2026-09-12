"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  createCategory,
  getCategories,
  getCategory,
  updateCategory,
  uploadCategoryImage,
  type Category,
  type CategoryPayload,
} from "@/lib/api/categories";
import { ApiError } from "@/lib/api/client";
import { useAppSelector } from "@/store/hooks";

const fieldClass =
  "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15 disabled:cursor-not-allowed disabled:bg-background disabled:text-muted";

type CategoryField =
  | "name"
  | "slug"
  | "description"
  | "parent"
  | "children"
  | "level"
  | "image"
  | "seo.title"
  | "seo.description"
  | "seo.keywords"
  | "isActive";
type FieldErrors = Partial<Record<CategoryField, string>>;

const categoryFields: CategoryField[] = [
  "name",
  "slug",
  "description",
  "parent",
  "children",
  "level",
  "image",
  "seo.title",
  "seo.description",
  "seo.keywords",
  "isActive",
];

function isCategoryField(value: string): value is CategoryField {
  return categoryFields.includes(value as CategoryField);
}

function normalizeCategoryField(value: string) {
  const normalized = value.replaceAll("[", ".").replaceAll("]", "");
  if (isCategoryField(normalized)) return normalized;
  const parts = normalized.split(".").filter(Boolean);
  const seoIndex = parts.indexOf("seo");
  if (seoIndex >= 0) {
    const seoField = `seo.${parts[seoIndex + 1] ?? ""}`;
    if (isCategoryField(seoField)) return seoField;
  }
  const lastPart = parts.at(-1) ?? normalized;
  return isCategoryField(lastPart) ? lastPart : null;
}

function messageText(value: unknown) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string").join(" ");
  }
  return null;
}

function getBackendMessage(error: ApiError) {
  const data = error.data;
  if (typeof data === "string") return data;
  if (!data || typeof data !== "object") return null;
  const body = data as Record<string, unknown>;
  return (
    messageText(body.message) ??
    (body.error && typeof body.error === "object"
      ? messageText((body.error as Record<string, unknown>).message)
      : null)
  );
}

function getBackendFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ApiError) || !error.data || typeof error.data !== "object") {
    return {};
  }

  const body = error.data as Record<string, unknown>;
  const source =
    body.errors ??
    (body.error && typeof body.error === "object"
      ? (body.error as Record<string, unknown>).errors
      : undefined);
  const errors: FieldErrors = {};

  if (source && typeof source === "object" && !Array.isArray(source)) {
    Object.entries(source as Record<string, unknown>).forEach(([key, value]) => {
      const field = normalizeCategoryField(key);
      const message =
        messageText(value) ??
        (value && typeof value === "object"
          ? messageText((value as Record<string, unknown>).message)
          : null);
      if (field && message) errors[field] = message;
    });
  }

  if (Array.isArray(source)) {
    source.forEach((value) => {
      if (!value || typeof value !== "object") return;
      const item = value as Record<string, unknown>;
      const rawField = item.field ?? item.path ?? item.property;
      const field = normalizeCategoryField(
        Array.isArray(rawField)
          ? rawField.map(String).join(".")
          : String(rawField ?? ""),
      );
      const message = messageText(item.message) ?? messageText(item.msg);
      if (field && message) errors[field] = message;
    });
  }

  const generalMessages = [
    ...(Array.isArray(body.message)
      ? body.message
      : typeof body.message === "string"
        ? [body.message]
        : []),
    ...(body.error &&
    typeof body.error === "object" &&
    Array.isArray((body.error as Record<string, unknown>).message)
      ? ((body.error as Record<string, unknown>).message as unknown[])
      : []),
  ];
  generalMessages.forEach((value) => {
    if (typeof value !== "string") return;
    const field = categoryFields.find((candidate) =>
      new RegExp(`(^|\\s)${candidate}([.\\s]|$)`, "i").test(value),
    );
    if (field && !errors[field]) errors[field] = value;
  });

  return errors;
}

function getSubmitError(error: unknown) {
  if (!(error instanceof ApiError)) {
    return "Something went wrong. Please try again.";
  }
  if (error.status === 400 || error.status === 422) {
    return getBackendMessage(error) ?? "Please review the category data.";
  }
  if (error.status === 404) return "Category not found.";
  if (error.status === 409) {
    return getBackendMessage(error) ?? "Category slug already exists.";
  }
  if (error.status === 401) {
    return "Your session is no longer authorized. Please sign in again.";
  }
  return getBackendMessage(error) ?? "Something went wrong. Please try again.";
}

function ParentCategoryPicker({
  categories,
  categoryId,
  value,
  disabled,
  error,
  onChange,
}: {
  categories: Category[];
  categoryId?: string;
  value: string;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const selected = categories.find((category) => category._id === value);
  const selectedLabel = selected
    ? `${selected.name} (Level ${selected.level})`
    : "None (Root Category)";
  const displayedQuery = query ?? selectedLabel;
  const normalizedQuery = displayedQuery.trim().toLowerCase();
  const matches = categories.filter((category) => {
    if (category._id === categoryId) return false;
    if (!normalizedQuery || displayedQuery === selectedLabel) return true;
    return `${category.name} level ${category.level}`
      .toLowerCase()
      .includes(normalizedQuery);
  });

  function choose(nextValue: string) {
    onChange(nextValue);
    setQuery(null);
    setOpen(false);
  }

  return (
    <div
      ref={containerRef}
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget)) {
          setQuery(null);
          setOpen(false);
        }
      }}
    >
      <label
        htmlFor="category-parent"
        className="mb-1.5 block text-sm font-medium"
      >
        Parent Category
      </label>
      <div className="relative">
        <input
          id="category-parent"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls="category-parent-options"
          aria-invalid={Boolean(error)}
          disabled={disabled}
          className={`${fieldClass} pr-10 ${error ? "border-danger" : ""}`}
          value={displayedQuery}
          placeholder="Search categories..."
          onFocus={(event) => {
            event.currentTarget.select();
            setOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setQuery(null);
              setOpen(false);
            } else if (event.key === "Enter" && open) {
              event.preventDefault();
              if (matches[0]) choose(matches[0]._id);
            }
          }}
        />
        <button
          type="button"
          aria-label="Toggle parent categories"
          disabled={disabled}
          tabIndex={-1}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted disabled:opacity-50"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setOpen((current) => !current)}
        >
          <span aria-hidden="true">▾</span>
        </button>
        {open && !disabled && (
          <div
            id="category-parent-options"
            role="listbox"
            className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lg"
          >
            {(!normalizedQuery ||
              "none root category".includes(normalizedQuery) ||
              displayedQuery === selectedLabel) && (
              <button
                type="button"
                role="option"
                aria-selected={!value}
                className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-background"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose("")}
              >
                None (Root Category)
              </button>
            )}
            {matches.map((category) => (
              <button
                key={category._id}
                type="button"
                role="option"
                aria-selected={category._id === value}
                className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-background"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(category._id)}
              >
                {category.name} (Level {category.level})
              </button>
            ))}
            {matches.length === 0 &&
              !"none root category".includes(normalizedQuery) && (
                <p className="px-3 py-2 text-sm text-muted">No categories found.</p>
              )}
          </div>
        )}
      </div>
      {error && <p className="mt-1.5 text-xs text-danger">{error}</p>}
    </div>
  );
}

function ChildrenCategoryPicker({
  categories,
  categoryId,
  values,
  disabled,
  error,
  onChange,
}: {
  categories: Category[];
  categoryId?: string;
  values: string[];
  disabled: boolean;
  error?: string;
  onChange: (values: string[]) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const matches = categories.filter(
    (category) =>
      category._id !== categoryId &&
      !values.includes(category._id) &&
      (!normalizedQuery ||
        `${category.name} level ${category.level}`
          .toLowerCase()
          .includes(normalizedQuery)),
  );

  function addChild(id: string) {
    if (id === categoryId || values.includes(id)) return;
    onChange([...values, id]);
    setQuery("");
    setOpen(true);
  }

  function removeChild(id: string) {
    onChange(values.filter((value) => value !== id));
  }

  return (
    <div
      ref={containerRef}
      className="sm:col-span-2"
      onBlur={(event) => {
        if (!containerRef.current?.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
    >
      <label
        htmlFor="category-children"
        className="mb-1.5 block text-sm font-medium"
      >
        Children
      </label>
      {values.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {values.map((id) => {
            const category = categories.find((item) => item._id === id);
            return (
              <span
                key={id}
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-background px-3 py-1 text-sm"
              >
                <span className="truncate">{category?.name ?? id}</span>
                <button
                  type="button"
                  aria-label={`Remove ${category?.name ?? id}`}
                  disabled={disabled}
                  className="text-muted hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() => removeChild(id)}
                >
                  <span aria-hidden="true">×</span>
                </button>
              </span>
            );
          })}
        </div>
      )}
      <div className="relative">
        <input
          id="category-children"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls="category-children-options"
          aria-invalid={Boolean(error)}
          disabled={disabled}
          className={`${fieldClass} ${error ? "border-danger" : ""}`}
          value={query}
          placeholder="Search categories to add..."
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
            } else if (event.key === "Enter" && open && matches[0]) {
              event.preventDefault();
              addChild(matches[0]._id);
            }
          }}
        />
        {open && !disabled && (
          <div
            id="category-children-options"
            role="listbox"
            aria-multiselectable="true"
            className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-lg"
          >
            {matches.map((category) => (
              <button
                key={category._id}
                type="button"
                role="option"
                aria-selected="false"
                className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-background"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => addChild(category._id)}
              >
                {category.name} (Level {category.level})
              </button>
            ))}
            {matches.length === 0 && (
              <p className="px-3 py-2 text-sm text-muted">
                {query ? "No categories found." : "All available categories are selected."}
              </p>
            )}
          </div>
        )}
      </div>
      <p className={`mt-1.5 text-xs ${error ? "text-danger" : "text-muted"}`}>
        {error ?? "Select one or more direct child categories."}
      </p>
    </div>
  );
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
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [productCount, setProductCount] = useState(0);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [parent, setParent] = useState("");
  const [children, setChildren] = useState<string[]>([]);
  const [level, setLevel] = useState("0");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoKeywords, setSeoKeywords] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [createdCategoryId, setCreatedCategoryId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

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
          setChildren(
            (category.children ?? []).filter((id) => id !== categoryId),
          );
          setLevel(String(category.level));
          setSeoTitle(category.seo?.title ?? "");
          setSeoDescription(category.seo?.description ?? "");
          setSeoKeywords(category.seo?.keywords?.join(", ") ?? "");
          setIsActive(category.isActive);
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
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

  function clearFieldError(field: CategoryField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  function validate() {
    const errors: FieldErrors = {};
    if (!name.trim()) errors.name = "Category name is required.";
    if (!slug.trim()) errors.slug = "Category slug is required.";
    const numericLevel = Number(level);
    if (level.trim() === "" || !Number.isInteger(numericLevel) || numericLevel < 0) {
      errors.level = "Enter a whole number of 0 or greater.";
    }
    if (categoriesError) {
      errors.parent = "Categories must load before the category can be saved.";
      errors.children = "Categories must load before children can be saved.";
    } else if (parent && !categories.some((category) => category._id === parent)) {
      errors.parent = "The selected parent category could not be found.";
    } else if (parent === categoryId) {
      errors.parent = "A category cannot be its own parent.";
    }
    if (new Set(children).size !== children.length) {
      errors.children = "A child category can only be selected once.";
    } else if (categoryId && children.includes(categoryId)) {
      errors.children = "A category cannot be its own child.";
    } else if (
      !categoriesError &&
      children.some((id) => !categories.some((category) => category._id === id))
    ) {
      errors.children = "One or more selected child categories could not be found.";
    }
    return errors;
  }

  function selectImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setFieldErrors((current) => ({
        ...current,
        image: "Select a valid image file.",
      }));
      return;
    }
    setSelectedImage(file);
    setPreviewUrl(URL.createObjectURL(file));
    clearFieldError("image");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submitting) return;
    const validationErrors = validate();
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length) {
      setFormError("Please fix the highlighted fields.");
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
      children,
      level: Number(level),
      isActive,
    };

    setSubmitting(true);
    setFormError(null);
    setFieldErrors({});
    let uploading = false;

    try {
      setSubmitStage(isEdit || createdCategoryId ? "Saving category..." : "Creating category...");
      let savedId = categoryId ?? createdCategoryId;
      if (savedId) {
        await updateCategory(savedId, payload, token);
      } else {
        const created = await createCategory(payload, token);
        savedId = created._id;
        if (!savedId) throw new Error("The category was created without an ID.");
        setCreatedCategoryId(savedId);
      }

      if (selectedImage) {
        uploading = true;
        setSubmitStage("Uploading image...");
        await uploadCategoryImage(savedId, selectedImage, token);
      }

      sessionStorage.setItem(
        "category-success-message",
        `Category ${isEdit ? "updated" : "created"} successfully.`,
      );
      router.replace("/categories");
      router.refresh();
    } catch (error) {
      const backendErrors = getBackendFieldErrors(error);
      if (uploading && !backendErrors.image) {
        backendErrors.image = getSubmitError(error);
      }
      setFieldErrors(backendErrors);
      setFormError(
        uploading
          ? "The category was saved, but its image could not be uploaded. Your form values and selected image have been kept so you can retry."
          : getSubmitError(error),
      );
      setSubmitting(false);
      setSubmitStage(null);
    }
  }

  if (loading) {
    return <Card className="text-center text-sm text-muted">Loading category...</Card>;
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

  const parentName = parent
    ? categories.find((category) => category._id === parent)?.name ?? "Unknown"
    : "Root";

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

      <Card>
        <h2 className="text-lg font-semibold">Category Details</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Input
            id="category-name"
            label="Name"
            required
            error={fieldErrors.name}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              clearFieldError("name");
            }}
          />
          <Input
            id="category-slug"
            label="Slug"
            required
            error={fieldErrors.slug}
            value={slug}
            onChange={(event) => {
              setSlug(event.target.value);
              clearFieldError("slug");
            }}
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
            aria-invalid={Boolean(fieldErrors.description)}
            className={`${fieldClass} ${fieldErrors.description ? "border-danger" : ""}`}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              clearFieldError("description");
            }}
          />
          {fieldErrors.description && (
            <p className="mt-1.5 text-xs text-danger">{fieldErrors.description}</p>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Hierarchy</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <ParentCategoryPicker
            categories={categories}
            categoryId={categoryId}
            value={parent}
            disabled={categoriesLoading || categoriesError}
            error={
              fieldErrors.parent ??
              (categoriesError
                ? "Unable to load categories. Reload to try again."
                : undefined)
            }
            onChange={(value) => {
              setParent(value);
              clearFieldError("parent");
            }}
          />
          <Input
            id="category-level"
            type="number"
            min="0"
            step="1"
            label="Level"
            required
            error={fieldErrors.level}
            value={level}
            onChange={(event) => {
              setLevel(event.target.value);
              clearFieldError("level");
            }}
          />
          <ChildrenCategoryPicker
            categories={categories}
            categoryId={categoryId}
            values={children}
            disabled={categoriesLoading || categoriesError}
            error={fieldErrors.children}
            onChange={(values) => {
              setChildren(values);
              clearFieldError("children");
            }}
          />
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Category Image</h2>
        <p className="mt-1 text-sm text-muted">
          Choose an image now, or replace the existing image. It uploads after the
          category details are saved.
        </p>
        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start">
          {image?.url && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted">Current image</p>
              <Image
                unoptimized
                src={image.url}
                alt={name || "Current category image"}
                width={192}
                height={128}
                className="h-32 w-48 rounded-md border border-border object-cover"
              />
            </div>
          )}
          {(previewUrl || !image?.url) && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-muted">
                {previewUrl ? "New image preview" : "Preview"}
              </p>
              {previewUrl ? (
                <Image
                  unoptimized
                  src={previewUrl}
                  alt={selectedImage?.name ?? "Selected category image"}
                  width={192}
                  height={128}
                  className="h-32 w-48 rounded-md border border-border object-cover"
                />
              ) : (
                <div className="flex h-32 w-48 items-center justify-center rounded-md border border-dashed border-border bg-background text-sm text-muted">
                  No image selected
                </div>
              )}
              {selectedImage && (
                <p className="mt-1 max-w-48 truncate text-xs text-muted">
                  {selectedImage.name}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <label className="inline-flex min-h-10 cursor-pointer items-center justify-center rounded-md border border-border bg-surface px-4 py-2 text-sm font-semibold hover:bg-background">
            {image?.url || selectedImage ? "Replace image" : "Upload image"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={submitting}
              onChange={selectImage}
            />
          </label>
          {selectedImage && !submitting && (
            <button
              type="button"
              className="text-sm font-medium text-danger hover:underline"
              onClick={() => {
                setSelectedImage(null);
                setPreviewUrl(null);
                clearFieldError("image");
              }}
            >
              Remove selection
            </button>
          )}
          {submitStage === "Uploading image..." && (
            <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
              <span className="size-4 animate-spin rounded-full border-2 border-border border-t-primary" />
              Uploading image...
            </span>
          )}
        </div>
        {fieldErrors.image && (
          <p className="mt-2 text-sm text-danger">{fieldErrors.image}</p>
        )}
        {isEdit && (
          <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-border pt-4 sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted">Parent</dt>
              <dd className="mt-1 text-sm font-medium">{parentName}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Level</dt>
              <dd className="mt-1 text-sm font-medium">{level || "0"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Children</dt>
              <dd className="mt-1 text-sm font-medium">{children.length}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Products</dt>
              <dd className="mt-1 text-sm font-medium">{productCount}</dd>
            </div>
          </dl>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">SEO</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Input
            id="category-seo-title"
            label="SEO Title"
            error={fieldErrors["seo.title"]}
            value={seoTitle}
            onChange={(event) => {
              setSeoTitle(event.target.value);
              clearFieldError("seo.title");
            }}
          />
          <Input
            id="category-seo-keywords"
            label="SEO Keywords"
            helperText="Separate keywords with commas."
            error={fieldErrors["seo.keywords"]}
            value={seoKeywords}
            onChange={(event) => {
              setSeoKeywords(event.target.value);
              clearFieldError("seo.keywords");
            }}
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
            aria-invalid={Boolean(fieldErrors["seo.description"])}
            className={`${fieldClass} ${fieldErrors["seo.description"] ? "border-danger" : ""}`}
            value={seoDescription}
            onChange={(event) => {
              setSeoDescription(event.target.value);
              clearFieldError("seo.description");
            }}
          />
          {fieldErrors["seo.description"] && (
            <p className="mt-1.5 text-xs text-danger">
              {fieldErrors["seo.description"]}
            </p>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Publishing</h2>
        <label className="mt-5 flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => {
              setIsActive(event.target.checked);
              clearFieldError("isActive");
            }}
          />
          Is Active
        </label>
        {fieldErrors.isActive && (
          <p className="mt-1.5 text-xs text-danger">{fieldErrors.isActive}</p>
        )}
      </Card>

      <div className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-border bg-background/95 py-4 sm:flex-row sm:items-center sm:justify-end">
        <Link
          href="/categories"
          className="inline-flex min-h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-semibold"
        >
          Cancel
        </Link>
        <Button type="submit" disabled={submitting}>
          {submitting
            ? submitStage ?? "Saving..."
            : isEdit
              ? "Save Changes"
              : createdCategoryId
                ? "Retry Save"
                : "Create Category"}
        </Button>
      </div>
    </form>
  );
}
