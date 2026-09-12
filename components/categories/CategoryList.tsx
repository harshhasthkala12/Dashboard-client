"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  deleteCategory,
  getCategories,
  type Category,
} from "@/lib/api/categories";
import { ApiError } from "@/lib/api/client";
import { useAppSelector } from "@/store/hooks";

function CategoryImage({ category }: { category: Category }) {
  return category.image?.url ? (
    <Image
      unoptimized
      src={category.image.url}
      alt={category.name}
      width={48}
      height={48}
      className="size-12 rounded-md border border-border object-cover"
    />
  ) : (
    <div className="flex size-12 items-center justify-center rounded-md border border-border bg-background text-[10px] text-muted">
      No image
    </div>
  );
}

export function CategoryList() {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [error, setError] = useState(false);
  const [reloadCount, setReloadCount] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const successMessage = sessionStorage.getItem("category-success-message");
    if (successMessage) {
      sessionStorage.removeItem("category-success-message");
      queueMicrotask(() => {
        if (active) setMessage(successMessage);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  const loadCategories = useCallback(
    (signal?: AbortSignal) => {
      if (!token) return;
      setError(false);
      getCategories(token, signal)
        .then(setCategories)
        .catch((requestError: unknown) => {
          if (
            requestError instanceof DOMException &&
            requestError.name === "AbortError"
          ) {
            return;
          }
          setError(true);
        });
    },
    [token],
  );

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) loadCategories(controller.signal);
    });
    return () => controller.abort();
  }, [loadCategories, reloadCount]);

  async function confirmDelete() {
    if (!token || !pendingDelete) return;
    setDeleting(true);
    setMessage(null);
    try {
      await deleteCategory(pendingDelete._id, token);
      setPendingDelete(null);
      setMessage("Category deleted successfully.");
      setCategories(null);
      setReloadCount((count) => count + 1);
    } catch (requestError) {
      if (requestError instanceof ApiError && requestError.status === 404) {
        setMessage("Category not found.");
      } else {
        setMessage("Unable to delete category.");
      }
    } finally {
      setDeleting(false);
    }
  }

  function getParentName(category: Category) {
    if (!category.parent) return "Root";
    return (
      categories?.find((item) => item._id === category.parent)?.name ??
      "Unknown"
    );
  }

  if (!categories && !error) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center text-sm text-muted">
        Loading categories...
      </div>
    );
  }

  if (error && !categories) {
    return (
      <div className="rounded-lg border border-border bg-surface p-8 text-center">
        <p className="text-sm font-medium">Unable to load categories.</p>
        <Button
          className="mt-4"
          variant="secondary"
          onClick={() => setReloadCount((count) => count + 1)}
        >
          Retry
        </Button>
      </div>
    );
  }

  if (!categories?.length) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center">
        <p className="font-medium">No categories yet.</p>
        <p className="mt-1 text-sm text-muted">Create your first category.</p>
        <Link
          href="/categories/new"
          className="mt-4 inline-flex min-h-10 items-center rounded-md bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
        >
          Create Category
        </Link>
      </div>
    );
  }

  return (
    <>
      {message && (
        <p
          role="status"
          className={`mb-4 rounded-md border p-3 text-sm ${
            message.endsWith("successfully.")
              ? "border-green-200 bg-green-50 text-success"
              : "border-red-200 bg-red-50 text-danger"
          }`}
        >
          {message}
        </p>
      )}

      <div className="grid gap-3 md:hidden">
        {categories.map((category) => (
          <article
            key={category._id}
            className="rounded-lg border border-border bg-surface p-4"
          >
            <div className="flex gap-3">
              <CategoryImage category={category} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{category.name}</p>
                <p className="truncate text-xs text-muted">{category.slug}</p>
              </div>
              <span className="text-xs text-muted">
                {category.isActive ? "Active" : "Inactive"}
              </span>
            </div>
            {category.description && (
              <p className="mt-3 line-clamp-2 text-sm text-muted">
                {category.description}
              </p>
            )}
            <p className="mt-3 text-sm font-medium">
              {category.productCount} product{category.productCount === 1 ? "" : "s"}
            </p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Parent</dt>
                <dd className="mt-0.5 font-medium">{getParentName(category)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Level</dt>
                <dd className="mt-0.5 font-medium">{category.level}</dd>
              </div>
            </dl>
            <div className="mt-4 flex gap-4 border-t border-border pt-3 text-sm">
              <Link
                href={`/categories/${category._id}/edit`}
                className="font-medium text-primary hover:underline"
              >
                Edit
              </Link>
              <button
                type="button"
                className="font-medium text-danger hover:underline"
                onClick={() => setPendingDelete(category)}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>

      <div className="hidden overflow-x-auto rounded-lg border border-border bg-surface md:block">
        <table className="w-full min-w-[1050px] text-left text-sm">
          <thead className="border-b border-border bg-background text-xs uppercase tracking-wide text-muted">
            <tr>
              {[
                "Image",
                "Category",
                "Description",
                "Parent",
                "Level",
                "Products",
                "Status",
                "Updated",
                "Actions",
              ].map((heading) => (
                <th key={heading} className="px-4 py-3 font-semibold">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => (
              <tr
                key={category._id}
                className="border-b border-border last:border-0"
              >
                <td className="px-4 py-3">
                  <CategoryImage category={category} />
                </td>
                <td className="px-4 py-3">
                  <p className="font-medium">{category.name}</p>
                  <p className="mt-1 text-xs text-muted">{category.slug}</p>
                </td>
                <td className="max-w-72 px-4 py-3 text-muted">
                  <p className="line-clamp-2">{category.description || "—"}</p>
                </td>
                <td className="px-4 py-3">{getParentName(category)}</td>
                <td className="px-4 py-3">{category.level}</td>
                <td className="px-4 py-3">
                  {category.productCount} product{category.productCount === 1 ? "" : "s"}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`rounded-full px-2 py-1 text-xs font-medium ${
                      category.isActive
                        ? "bg-green-50 text-success"
                        : "bg-gray-100 text-muted"
                    }`}
                  >
                    {category.isActive ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-muted">
                  {category.updatedAt
                    ? new Date(category.updatedAt).toLocaleDateString()
                    : "—"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-3">
                    <Link
                      href={`/categories/${category._id}/edit`}
                      className="font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      className="font-medium text-danger hover:underline"
                      onClick={() => setPendingDelete(category)}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-sm text-muted">
        {categories.length} categor{categories.length === 1 ? "y" : "ies"}
      </p>

      {pendingDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setPendingDelete(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-category-title"
            className="w-full max-w-md rounded-lg bg-surface p-6 shadow-xl"
          >
            <h2 id="delete-category-title" className="text-lg font-semibold">
              Delete this category?
            </h2>
            <p className="mt-2 text-sm text-muted">
              Are you sure you want to delete &quot;{pendingDelete.name}&quot;?
              Products currently using this category may be affected.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button
                variant="secondary"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
              >
                Cancel
              </Button>
              <Button disabled={deleting} onClick={confirmDelete}>
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
