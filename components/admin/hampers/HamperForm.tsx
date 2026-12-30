"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  createHamper,
  getHamper,
  getHamperError,
  updateHamper,
  type HamperImage,
  type HamperItem,
  type HamperStatus,
  type UpdateHamperPayload,
} from "@/lib/api/hampers";
import {
  deleteProductImage,
  uploadProductImages,
  type Product,
} from "@/lib/api/products";
import { clearStoredAuth } from "@/lib/auth/storage";
import { generateProductId, getFirebaseImagePath } from "@/lib/utils/product-id";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";
import { HamperImages, type PendingHamperImage } from "./HamperImages";
import { HamperProductCard } from "./HamperProductCard";
import { HamperProductPicker } from "./HamperProductPicker";
import { HamperSummary } from "./HamperSummary";

const statuses: HamperStatus[] = ["draft", "active", "inactive", "archived"];
const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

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

function getSubmitError(error: unknown) {
  const hamperError = getHamperError(error);
  if (hamperError?.code === "VALIDATION_ERROR") return hamperError.message;
  if (hamperError?.code === "HAMPER_CONFLICT") return "A hamper with this slug or internal ID already exists.";
  if (hamperError?.code === "HAMPER_NOT_FOUND") return "Hamper not found.";
  if (hamperError?.code === "UNAUTHORIZED") return "Your session is no longer authorized. Please sign in again.";
  return error instanceof Error ? error.message : "Unable to save the hamper. Please try again.";
}

export function HamperForm({ hamperMongoId }: { hamperMongoId?: string }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const isEdit = Boolean(hamperMongoId);
  const [loading, setLoading] = useState(isEdit);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [longDescription, setLongDescription] = useState("");
  const [pricing, setPricing] = useState("");
  const [status, setStatus] = useState<HamperStatus>("draft");
  const [tags, setTags] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [items, setItems] = useState<HamperItem[]>([]);
  const [existingImages, setExistingImages] = useState<HamperImage[]>([]);
  const [removedImages, setRemovedImages] = useState<HamperImage[]>([]);
  const [pendingImages, setPendingImages] = useState<PendingHamperImage[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);

  const signOut = useCallback(() => {
    clearStoredAuth();
    dispatch(clearCredentials());
    router.replace("/login");
  }, [dispatch, router]);

  useEffect(() => {
    if (!hamperMongoId || !token) return;
    const controller = new AbortController();
    getHamper(hamperMongoId, token, controller.signal)
      .then((hamper) => {
        setLoadedId(hamper.hamperId);
        setName(hamper.name);
        setSlug(hamper.slug);
        setShortDescription(hamper.shortDescription ?? "");
        setLongDescription(hamper.longDescription ?? "");
        setPricing(String(hamper.pricing));
        setStatus(hamper.status);
        setTags(hamper.tags.join(", "));
        setIsAvailable(hamper.isAvailable);
        setIsFeatured(hamper.isFeatured);
        setExistingImages([...hamper.images].sort((a, b) => a.position - b.position));
        setItems(hamper.items);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (getHamperError(error)?.code === "UNAUTHORIZED") {
          signOut();
          return;
        }
        setLoadError(getHamperError(error)?.code === "HAMPER_NOT_FOUND" ? "Hamper not found." : "Unable to load hamper.");
        setLoading(false);
      });
    return () => controller.abort();
  }, [hamperMongoId, signOut, token]);

  function addProduct(product: Product) {
    setItems((current) => {
      const existingIndex = current.findIndex((item) => item.product._id === product._id);
      if (existingIndex >= 0) {
        return current.map((item, index) => index === existingIndex ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [
        ...current,
        {
          product: {
            _id: product._id,
            productId: product.productId,
            name: product.name,
            images: product.images,
            pricing: product.pricing,
            status: product.status,
            isAvailable: product.isAvailable,
            sku: product.variants[0]?.sku,
          },
          quantity: 1,
          customization: { text: false, images: false, spotifyLink: false },
        },
      ];
    });
  }

  function validate() {
    if (!name.trim() || !slug.trim()) return "Hamper name and slug are required.";
    if (pricing.trim() === "" || !Number.isFinite(Number(pricing)) || Number(pricing) < 0) return "Enter a valid non-negative hamper price.";
    if (items.length === 0) return "Add at least one product to the hamper.";
    if (items.some((item) => !Number.isInteger(item.quantity) || item.quantity < 1)) return "Every product quantity must be a whole number of at least 1.";
    const parsedTags = tags.split(",").map((value) => value.trim()).filter(Boolean);
    if (parsedTags.length > 20) return "A hamper can contain at most 20 tags.";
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

    setSubmitting(true);
    setFormError(null);
    try {
      const generatedHamperId = isEdit ? null : generateProductId();
      const imageOwnerId = isEdit ? loadedId : generatedHamperId;
      let uploadedImages: HamperImage[] = [];

      if (pendingImages.length) {
        if (!imageOwnerId) throw new Error("Image upload is unavailable because the hamper has no internal ID.");
        setSubmitStage("Uploading images...");
        const uploaded = await uploadProductImages(imageOwnerId, pendingImages.map((image) => image.file), token);
        uploadedImages = uploaded.images.map((image, index) => ({
          url: image.url,
          altText: pendingImages[index].altText.trim() || name.trim(),
          position: existingImages.length + index,
        }));
      }

      if (isEdit && removedImages.length) {
        setSubmitStage("Removing deleted images...");
        const paths = removedImages.map((image) => getFirebaseImagePath(image.url));
        if (paths.some((path) => !path)) throw new Error("An existing image has an invalid Firebase URL and could not be deleted.");
        await Promise.all(paths.map((path) => deleteProductImage(path!, token)));
      }

      const payload: UpdateHamperPayload = {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        ...(shortDescription.trim() ? { shortDescription: shortDescription.trim() } : {}),
        ...(longDescription.trim() ? { longDescription: longDescription.trim() } : {}),
        images: [...existingImages, ...uploadedImages].map((image, position) => ({
          url: image.url,
          ...(image.altText?.trim() ? { altText: image.altText.trim() } : {}),
          position,
        })),
        products: items.map((item) => ({
          product: item.product._id,
          quantity: item.quantity,
          customization: { ...item.customization },
        })),
        pricing: Number(pricing),
        tags: tags.split(",").map((value) => value.trim()).filter(Boolean),
        status,
        isAvailable,
        isFeatured,
      };

      setSubmitStage(isEdit ? "Updating hamper..." : "Creating hamper...");
      if (isEdit && hamperMongoId) {
        await updateHamper(hamperMongoId, payload, token);
      } else {
        if (!generatedHamperId) throw new Error("Unable to generate a valid internal hamper ID.");
        await createHamper({ ...payload, hamperId: generatedHamperId }, token);
      }
      router.replace("/admin/hampers");
    } catch (error) {
      if (getHamperError(error)?.code === "UNAUTHORIZED") signOut();
      setFormError(getSubmitError(error));
      setSubmitting(false);
      setSubmitStage(null);
    }
  }

  if (loading) return <Card className="text-center text-sm text-muted">Loading hamper...</Card>;
  if (loadError) return (
    <Card className="text-center">
      <p className="text-sm font-medium text-danger">{loadError}</p>
      <Link href="/admin/hampers" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Back to hampers</Link>
    </Card>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {formError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{formError}</p>}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-5">
          <Section title="Basic Information">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="hamper-name" label="Hamper Name" required maxLength={200} disabled={submitting} value={name} onChange={(event) => setName(event.target.value)} />
              <Input id="hamper-slug" label="Slug" required maxLength={220} disabled={submitting} value={slug} onChange={(event) => setSlug(event.target.value)} />
            </div>
            <div className="mt-4"><Input id="hamper-short-description" label="Short Description" maxLength={500} disabled={submitting} value={shortDescription} onChange={(event) => setShortDescription(event.target.value)} /></div>
            <div className="mt-4">
              <FieldLabel htmlFor="hamper-long-description">Long Description</FieldLabel>
              <textarea id="hamper-long-description" rows={5} disabled={submitting} className={fieldClass} value={longDescription} onChange={(event) => setLongDescription(event.target.value)} />
            </div>
            <div className="mt-4"><Input id="hamper-tags" label="Tags" helperText="Separate multiple tags with commas. Maximum 20." disabled={submitting} value={tags} onChange={(event) => setTags(event.target.value)} /></div>
          </Section>

          <Section title="Images" description="Uses the Product image uploader. JPG, PNG, GIF, or WEBP; up to 20 images, 10 MB each.">
            <HamperImages
              hamperName={name}
              existingImages={existingImages}
              pendingImages={pendingImages}
              disabled={submitting}
              onExistingImagesChange={setExistingImages}
              onRemoveExisting={(image) => {
                setRemovedImages((current) => [...current, image]);
                setExistingImages((current) => current.filter((item) => item.url !== image.url));
              }}
              onPendingImagesChange={setPendingImages}
            />
            {submitStage?.includes("images") && <p className="mt-2 text-sm text-muted">{submitStage}</p>}
          </Section>

          <Section title="Pricing">
            <div className="max-w-sm"><Input id="hamper-pricing" type="number" min="0" step="any" label="Hamper Price" required disabled={submitting} value={pricing} onChange={(event) => setPricing(event.target.value)} /></div>
          </Section>

          <Section title="Hamper Contents" description="Search active products and configure the options available for each included item.">
            <HamperProductPicker disabled={submitting} onSelect={addProduct} onUnauthorized={signOut} />
            {items.length > 0 ? (
              <div className="mt-5 space-y-3">
                {items.map((item, index) => (
                  <HamperProductCard
                    key={item.product._id}
                    item={item}
                    index={index}
                    disabled={submitting}
                    onChange={(next) => setItems((current) => current.map((entry, itemIndex) => itemIndex === index ? next : entry))}
                    onRemove={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-5 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">No products added yet.</div>
            )}
          </Section>

          <Section title="Publishing">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <FieldLabel htmlFor="hamper-status">Status</FieldLabel>
                <select id="hamper-status" disabled={submitting} className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value as HamperStatus)}>
                  {statuses.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 pt-7 text-sm font-medium"><input type="checkbox" disabled={submitting} checked={isAvailable} onChange={(event) => setIsAvailable(event.target.checked)} />Is Available</label>
              <label className="flex items-center gap-2 pt-7 text-sm font-medium"><input type="checkbox" disabled={submitting} checked={isFeatured} onChange={(event) => setIsFeatured(event.target.checked)} />Is Featured</label>
            </div>
          </Section>
        </div>

        <HamperSummary
          name={name}
          pricing={pricing}
          status={status}
          isAvailable={isAvailable}
          isFeatured={isFeatured}
          existingImages={existingImages}
          pendingPreviewUrl={pendingImages[0]?.previewUrl}
          items={items}
        />
      </div>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t border-border bg-background/95 py-4">
        <Link href="/admin/hampers" className="inline-flex min-h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold">Cancel</Link>
        <Button type="submit" disabled={submitting}>{submitting ? submitStage ?? "Saving..." : isEdit ? "Save Changes" : "Create Hamper"}</Button>
      </div>
    </form>
  );
}
