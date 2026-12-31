"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getCustomers, type Customer } from "@/lib/api/customers";
import { getProducts, type Product } from "@/lib/api/products";
import {
  createReview,
  deleteReview,
  getReviews,
  moderateReview,
  reviewError,
  updateReview,
  uploadReviewImages,
  type Review,
  type ReviewImage,
  type ReviewList,
} from "@/lib/api/reviews";
import { useAppSelector } from "@/store/hooks";

const field =
  "w-full rounded-md border border-border bg-surface px-3 py-2 text-sm";

export function ReviewsManager() {
  const token = useAppSelector((state) => state.auth.accessToken);
  const [list, setList] = useState<ReviewList | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [filters, setFilters] = useState({ customer_name: "", product_id: "" });
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [optionsRefresh, setOptionsRefresh] = useState(0);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<Review | null>(null);
  const [productId, setProductId] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<ReviewImage[]>([]);
  const [files, setFiles] = useState<File[]>([]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      if (!controller.signal.aborted) {
        setLoading(true);
        setError("");
      }
    });
    getReviews({ page, limit: 20, ...filters }, token, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setList(result);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(reviewError(cause));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [page, refresh, token, filters]);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    async function allProducts() {
      const result: Product[] = [];
      let nextPage = 1;
      while (!controller.signal.aborted) {
        const response = await getProducts(
          { page: nextPage, limit: 100 },
          token!,
          controller.signal,
        );
        result.push(...response.products);
        if (nextPage >= response.pagination.totalPages) break;
        nextPage += 1;
      }
      return result;
    }
    Promise.all([allProducts(), getCustomers(token, controller.signal)])
      .then(([p, c]) => {
        if (!controller.signal.aborted) {
          setProducts(p);
          setCustomers(c);
          setOptionsError("");
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setOptionsError(reviewError(cause));
      });
    return () => controller.abort();
  }, [token, optionsRefresh]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setFilters({ customer_name: search.trim(), product_id: productFilter });
  }

  function reset() {
    setEditing(null);
    setProductId("");
    setCustomerId("");
    setCustomerName("");
    setRating(5);
    setComment("");
    setImages([]);
    setFiles([]);
    setFormError("");
  }
  function edit(review: Review) {
    setEditing(review);
    setProductId(review.product_id?._id ?? "");
    setCustomerId("");
    setCustomerName(review.customer_name);
    setRating(review.rating);
    setComment(review.comment);
    setImages(review.images);
    setFiles([]);
    setFormError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    if (!editing && !productId) {
      setFormError("Choose a product.");
      return;
    }
    if (!editing && !customerId && !customerName.trim()) {
      setFormError("Enter a reviewer name or select a registered customer.");
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setFormError("Choose a rating from 1 to 5.");
      return;
    }
    if (!comment.trim()) {
      setFormError("Enter a comment.");
      return;
    }
    if (files.length + images.length > 5) {
      setFormError("Choose at most five images.");
      return;
    }
    if (files.some((file) => !["image/jpeg", "image/png", "image/gif", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)) {
      setFormError("Images must be JPG, PNG, GIF, or WEBP and at most 10 MB each.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const uploaded = files.length
        ? await uploadReviewImages(files, token)
        : { images: [] };
      const allImages = [
        ...images,
        ...uploaded.images.map((image) => image.url),
      ];
      if (editing)
        await updateReview(
          editing._id,
          { rating, comment: comment.trim(), images: allImages },
          token,
        );
      else
        await createReview(
          {
            product_id: productId,
            ...(customerId ? { customer_id: customerId } : { customer_name: customerName.trim() }),
            rating,
            comment: comment.trim(),
            images: allImages,
          },
          token,
        );
      reset();
      setActionError("");
      setMessage(editing ? "Review updated." : "Review added.");
      setRefresh((value) => value + 1);
    } catch (cause) {
      setFormError(reviewError(cause));
    } finally {
      setSaving(false);
    }
  }
  async function remove(review: Review) {
    if (!token || !window.confirm(`Delete ${review.customer_name}'s review?`))
      return;
    setActionError("");
    setMessage("");
    setDeletingId(review._id);
    try {
      await deleteReview(review._id, token);
      setMessage("Review deleted.");
      if (page > 1 && list?.reviews.length === 1) setPage(page - 1);
      else setRefresh((value) => value + 1);
    } catch (cause) {
      setActionError(reviewError(cause));
    } finally {
      setDeletingId("");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reviews</h1>
        <p className="mt-1 text-sm text-muted">
          Manage customer and historical product reviews.
        </p>
      </div>
      {message && <p role="status" className="text-sm text-primary">{message}</p>}
      {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
      <Card>
      <form
        onSubmit={submit}
        className="space-y-4"
      >
        <h2 className="text-lg font-semibold">
          {editing ? "Edit review" : "Add historical review"}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">
            Product
            <select
              className={field}
              value={productId}
              disabled={Boolean(editing) || saving}
              onChange={(event) => setProductId(event.target.value)}
              required
            >
              <option value="">Select product</option>
              {products.map((product) => (
                <option key={product._id} value={product._id}>
                  {product.name}
                </option>
              ))}
            </select>
          </label>
          {!editing && (
            <label className="space-y-1 text-sm font-medium">
              Registered customer (optional)
              <select
                className={field}
                value={customerId}
                disabled={saving}
                onChange={(event) => setCustomerId(event.target.value)}
              >
                <option value="">Guest or historical reviewer</option>
                {customers.map((customer) => (
                  <option key={customer._id} value={customer._id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(!customerId || editing) && (
            <label className="space-y-1 text-sm font-medium">
              Customer name
              <input
                className={field}
                value={customerName}
                disabled={Boolean(editing) || saving}
                maxLength={200}
                required={!editing && !customerId}
                onChange={(event) => setCustomerName(event.target.value)}
              />
            </label>
          )}
          <label className="space-y-1 text-sm font-medium">
            Rating
            <select
              className={field}
              value={rating}
              disabled={saving}
              onChange={(event) => setRating(Number(event.target.value))}
            >
              {[1, 2, 3, 4, 5].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="block space-y-1 text-sm font-medium">
          Comment
          <textarea
            className={field}
            value={comment}
            disabled={saving}
            maxLength={5000}
            rows={3}
            required
            onChange={(event) => setComment(event.target.value)}
          />
        </label>
        <label className="block space-y-1 text-sm font-medium">
          Images (optional, up to 5)
          <input
            key={refresh}
            className={field}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp"
            multiple
            disabled={saving}
            onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
          />
        </label>
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 text-sm">
            {images.map((image) => (
              <button
                type="button"
                key={image}
                className="underline"
                onClick={() =>
                  setImages((current) =>
                    current.filter((item) => item !== image),
                  )
                }
              >
                Remove image
              </button>
            ))}
          </div>
        )}
        {formError && (
          <p role="alert" className="text-sm text-danger">
            {formError}
          </p>
        )}
        <div className="flex gap-2">
          <Button disabled={saving} type="submit">
            {saving ? "Saving..." : editing ? "Save changes" : "Add review"}
          </Button>
          {editing && (
            <Button type="button" variant="secondary" onClick={reset}>
              Cancel
            </Button>
          )}
        </div>
      </form>
      </Card>
      {optionsError && <div role="alert" className="flex items-center gap-3 text-sm text-danger">Could not load products or customers: {optionsError}<Button type="button" variant="secondary" onClick={() => setOptionsRefresh((value) => value + 1)}>Retry</Button></div>}
      <Card className="p-0">
      <section>
        <div className="border-b border-border px-5 py-4">
          <h2 className="font-semibold">All reviews</h2>
        </div>
        <form onSubmit={applyFilters} className="grid gap-3 border-b border-border p-5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="space-y-1 text-sm font-medium">Search reviewer name<input className={field} value={search} maxLength={200} onChange={(event) => setSearch(event.target.value)} /></label>
          <label className="space-y-1 text-sm font-medium">Filter by product<select className={field} value={productFilter} onChange={(event) => setProductFilter(event.target.value)}><option value="">All products</option>{products.map((product) => <option key={product._id} value={product._id}>{product.name}</option>)}</select></label>
          <Button type="submit">Apply filters</Button>
        </form>
        {error && (
          <div role="alert" className="p-5 text-sm text-danger">
            {error}{" "}
            <Button
              type="button"
              variant="secondary"
              onClick={() => setRefresh((value) => value + 1)}
            >
              Retry
            </Button>
          </div>
        )}
        {loading ? (
          <p className="p-5 text-sm text-muted">Loading reviews...</p>
        ) : error ? null : list?.reviews.length === 0 ? (
          <p className="p-5 text-sm text-muted">No reviews found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="bg-background text-xs uppercase text-muted">
                <tr>
                  {[
                    "Customer",
                    "Product",
                    "Rating",
                    "Status",
                    "Comment",
                    "Created",
                    "Actions",
                  ].map((heading) => (
                    <th key={heading} className="px-4 py-3">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list?.reviews.map((review) => (
                  <tr
                    key={review._id}
                    className="border-t border-border align-top"
                  >
                    <td className="px-4 py-3 font-medium">
                      {review.customer_name}
                    </td>
                    <td className="px-4 py-3">
                      {review.product_id?.name ?? "Unknown product"}
                    </td>
                    <td className="px-4 py-3">{review.rating}/5</td>
                    <td className="px-4 py-3">{review.status}</td>
                    <td className="max-w-sm px-4 py-3">
                      <p className="line-clamp-3">{review.comment}</p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {new Date(review.createdAt).toLocaleDateString()}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={() => edit(review)}
                        >
                          Edit
                        </Button>
                        {review.status !== 'approved' && <Button type="button" variant="secondary" onClick={async () => { if (!token) return; try { await moderateReview(review._id, 'approved', token); setRefresh((value) => value + 1); } catch (cause) { setActionError(reviewError(cause)); } }}>Approve</Button>}
                        {review.status !== 'rejected' && <Button type="button" variant="secondary" onClick={async () => { if (!token) return; try { await moderateReview(review._id, 'rejected', token); setRefresh((value) => value + 1); } catch (cause) { setActionError(reviewError(cause)); } }}>Reject</Button>}
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={Boolean(deletingId)}
                          onClick={() => remove(review)}
                        >
                          {deletingId === review._id ? "Deleting..." : "Delete"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-border px-5 py-3 text-sm">
          <span>
            {list?.total ?? 0} reviews · Page {page} of{" "}
            {Math.max(list?.pagination.totalPages ?? 1, 1)}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={page >= (list?.pagination.totalPages ?? 1) || loading}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </section>
      </Card>
    </div>
  );
}
