"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import {
  createProduct,
  deleteProductImage,
  getProduct,
  updateProduct,
  uploadProductImages,
  type ProductAttribute,
  type ProductImage,
  getProductError,
  type ProductCustomization,
  type ProductStatus,
  type UpdateProductPayload,
} from "@/lib/api/products";
import { getCategories, type Category } from "@/lib/api/categories";
import { generateProductId, getFirebaseImagePath } from "@/lib/utils/product-id";
import { clearStoredAuth } from "@/lib/auth/storage";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { clearCredentials } from "@/store/slices/authSlice";

type VariantAttributeForm = { key: string; value: string };
type VariantForm = {
  _id?: string;
  sku: string;
  name: string;
  attributes: VariantAttributeForm[];
  price: string;
  imageUrl: string;
  pendingImage?: File;
  previewUrl?: string;
  imageError?: string;
  isActive: boolean;
};
type PendingImage = { file: File; previewUrl: string; altText: string };

const statuses: ProductStatus[] = ["draft", "active", "inactive", "archived"];
const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const imageAccept = ".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp";
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const allowedImageExtensions = new Set(["jpg", "jpeg", "png", "gif", "webp"]);
const maxImageSize = 10 * 1024 * 1024;

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <Card><div className="mb-5"><h2 className="text-lg font-semibold">{title}</h2>{description && <p className="mt-1 text-sm text-muted">{description}</p>}</div>{children}</Card>;
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">{children}</label>;
}

function optionalNumber(value: string) {
  return value.trim() === "" ? undefined : Number(value);
}

function validateImageFiles(files: File[]) {
  if (files.some((file) => !allowedImageTypes.has(file.type) || !allowedImageExtensions.has(file.name.split(".").pop()?.toLowerCase() ?? ""))) {
    return "Only JPG, JPEG, PNG, GIF, and WEBP images are allowed.";
  }
  if (files.some((file) => file.size > maxImageSize)) return "Each image must be 10 MB or smaller.";
  return null;
}

function getSubmitError(error: unknown) {
  const productError = getProductError(error);
  if (productError?.code === "VALIDATION_ERROR") return productError.message;
  if (productError?.code === "PRODUCT_CONFLICT") return "Product slug or variant SKU already exists.";
  if (productError?.code === "PRODUCT_NOT_FOUND") return "Product not found.";
  if (productError?.code === "UNAUTHORIZED") return "Your session is no longer authorized. Please sign in again.";
  return "Unable to save the product. Please try again.";
}

export function ProductForm({ productMongoId }: { productMongoId?: string }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.accessToken);
  const isEdit = Boolean(productMongoId);
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState(false);
  const [existingProductId, setExistingProductId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [longDescription, setLongDescription] = useState("");
  const [category, setCategory] = useState("");
  const [pricing, setPricing] = useState("");
  const [status, setStatus] = useState<ProductStatus>("draft");
  const [tags, setTags] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [seoKeywords, setSeoKeywords] = useState("");
  const [canonicalUrl, setCanonicalUrl] = useState("");
  const [variants, setVariants] = useState<VariantForm[]>([]);
  const [attributes, setAttributes] = useState<ProductAttribute[]>([]);
  const [customization, setCustomization] = useState<ProductCustomization>({
    text: false,
    images: false,
    spotifyLink: false,
  });
  const [existingImages, setExistingImages] = useState<ProductImage[]>([]);
  const [removedImages, setRemovedImages] = useState<ProductImage[]>([]);
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [imageError, setImageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitStage, setSubmitStage] = useState<string | null>(null);
  const variantPreviewUrls = useRef(new Set<string>());

  useEffect(() => {
    const previewUrls = variantPreviewUrls.current;
    return () => {
      previewUrls.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
      previewUrls.clear();
    };
  }, []);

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

    if (productMongoId) {
      getProduct(productMongoId, token, controller.signal)
        .then((product) => {
          setExistingProductId(product.productId);
          setName(product.name);
          setSlug(product.slug);
          setShortDescription(product.shortDescription ?? "");
          setLongDescription(product.longDescription ?? "");
          setCategory(typeof product.category === "string" ? product.category : "");
          setPricing(String(product.pricing));
          setStatus(product.status);
          setTags(product.tags.join(", "));
          setIsAvailable(product.isAvailable);
          setIsFeatured(product.isFeatured);
          setSeoTitle(product.seo.title ?? "");
          setSeoDescription(product.seo.description ?? "");
          setSeoKeywords(product.seo.keywords.join(", "));
          setCanonicalUrl(product.seo.canonicalUrl ?? "");
          setExistingImages([...product.images].sort((a, b) => a.position - b.position));
          setVariants(product.variants.map((variant) => (
            {
              ...variant,
              price: variant.price === undefined ? "" : String(variant.price),
              imageUrl: variant.imageUrl ?? "",
              attributes: Object.entries(variant.attributes).map(([key, value]) => ({ key, value }))
            })));
          setAttributes(product.attributes);
          setCustomization(product.customization);
          setLoading(false);
        })
        .catch((error: unknown) => {
          if (error instanceof DOMException && error.name === "AbortError") return;
          const productError = getProductError(error);
          if (productError?.code === "UNAUTHORIZED") {
            clearStoredAuth();
            dispatch(clearCredentials());
            router.replace("/login");
            return;
          }
          setLoadError(productError?.code === "PRODUCT_NOT_FOUND" ? "Product not found." : "Unable to load product.");
          setLoading(false);
        });
    }
    return () => controller.abort();
  }, [dispatch, productMongoId, router, token]);

  function selectImages(files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    const totalImages =
      existingImages.length + pendingImages.length + selected.length;

    if (totalImages > 20) {
      return setImageError("Maximum 20 images allowed.");
    }
    const validationError = validateImageFiles(selected);
    if (validationError) return setImageError(validationError);
    setImageError(null);
    setPendingImages((current) => [...current, ...selected.map((file) => ({ file, previewUrl: URL.createObjectURL(file), altText: name.trim() }))]);
  }

  function selectVariantImage(index: number, files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    const validationError = validateImageFiles([file]);
    if (validationError) {
      setVariants((current) => current.map((variant, variantIndex) => variantIndex === index ? { ...variant, imageError: validationError } : variant));
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    variantPreviewUrls.current.add(previewUrl);
    setVariants((current) => current.map((variant, variantIndex) => {
      if (variantIndex !== index) return variant;
      if (variant.previewUrl) {
        URL.revokeObjectURL(variant.previewUrl);
        variantPreviewUrls.current.delete(variant.previewUrl);
      }
      return { ...variant, pendingImage: file, previewUrl, imageError: undefined };
    }));
  }

  function removePendingVariantImage(index: number) {
    setVariants((current) => current.map((variant, variantIndex) => {
      if (variantIndex !== index) return variant;
      if (variant.previewUrl) {
        URL.revokeObjectURL(variant.previewUrl);
        variantPreviewUrls.current.delete(variant.previewUrl);
      }
      return { ...variant, pendingImage: undefined, previewUrl: undefined, imageError: undefined };
    }));
  }

  function removePendingImage(index: number) {
    setPendingImages((current) => {
      URL.revokeObjectURL(current[index].previewUrl);
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
  }

  function moveImage<T>(items: T[], index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= items.length) return items;
    const next = [...items];
    [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
    return next;
  }

  function addVariant() {
    setVariants((current) => [...current,
    {
      sku: "",
      name: "",
      attributes: [],
      price: "",
      imageUrl: "", isActive: true
    }]);
  }

  function validate() {
    if (!name.trim() || !slug.trim() || !category) return "Product name, slug, and category are required.";
    if (categoriesError || categories.length === 0) return "Categories must load before the product can be saved.";
    if (pricing.trim() === "" || !Number.isFinite(Number(pricing)) || Number(pricing) < 0) return "Enter a valid non-negative product price.";
    if (variants.some((variant) => !variant.sku.trim() || !variant.name.trim())) return "Every variant requires a SKU and name.";
    if (variants.some((variant) => [
      variant.price].some((value) => value !== "" && (!Number.isFinite(Number(value)) || Number(value) < 0)))) return "Variant prices must be non-negative numbers.";
    if (attributes.some((attribute) => !attribute.name.trim())) return "Every attribute requires a name.";
    return null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || submitting) return;
    const validationError = validate();
    if (validationError) return setFormError(validationError);

    setSubmitting(true);
    setFormError(null);
    try {
      const createProductId = isEdit ? null : generateProductId();
      const uploadProductId = isEdit ? existingProductId : createProductId;
      const pendingVariantImages = variants.flatMap((variant) => variant.pendingImage ? [variant.pendingImage] : []);
      let uploadedImages: ProductImage[] = [];
      let finalVariants = variants;
      const replacedVariantImageUrls: string[] = [];
      if (pendingImages.length || pendingVariantImages.length) setSubmitStage("Uploading images...");
      if (pendingImages.length) {
        if (!uploadProductId) {
          throw new Error(
            "New image upload is unavailable because the product response has no product ID.",
          );
        }
        const uploaded = await uploadProductImages(uploadProductId, pendingImages.map((image) => image.file), token);
        uploadedImages = uploaded.images.map((image, index) => ({ url: image.url, altText: pendingImages[index].altText.trim() || name.trim(), position: existingImages.length + index }));
      }

      if (pendingVariantImages.length) {
        if (!uploadProductId) {
          throw new Error(
            "Variant image upload is unavailable because the product response has no product ID.",
          );
        }
        const uploaded = await uploadProductImages(uploadProductId, pendingVariantImages, token);
        if (uploaded.images.length !== pendingVariantImages.length) throw new Error("Some variant images could not be uploaded.");
        let uploadedImageIndex = 0;
        finalVariants = variants.map((variant) => {
          if (!variant.pendingImage) return variant;
          if (variant.imageUrl.trim()) replacedVariantImageUrls.push(variant.imageUrl.trim());
          return { ...variant, imageUrl: uploaded.images[uploadedImageIndex++].url };
        });
      }

      if (isEdit && removedImages.length) {
        setSubmitStage("Removing deleted images...");
        const paths = removedImages.map((image) => getFirebaseImagePath(image.url));
        if (paths.some((path) => !path)) throw new Error("An existing image has an invalid Firebase URL and could not be deleted.");
        await Promise.all(paths.map((path) => deleteProductImage(path!, token)));
      }

      const finalImages = [...existingImages, ...uploadedImages].map((image, position) => ({ url: image.url, ...(image.altText ? { altText: image.altText } : {}), position }));
      const payload: UpdateProductPayload = {
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        ...(shortDescription.trim() ? { shortDescription: shortDescription.trim() } : {}),
        ...(longDescription.trim() ? { longDescription: longDescription.trim() } : {}),
        category,
        pricing: Number(pricing),
        images: finalImages,
        variants: finalVariants.map((variant) => ({
          sku: variant.sku.trim(),
          name: variant.name.trim(),
          attributes: Object.fromEntries(variant.attributes.filter((item) => item.key.trim()).map((item) => [item.key.trim(), item.value.trim()])),
          ...(optionalNumber(variant.price) === undefined ? {} : { price: optionalNumber(variant.price) }),
          ...(variant.imageUrl.trim() ? { imageUrl: variant.imageUrl.trim() } : {}), isActive: variant.isActive
        })),
        attributes: attributes.map((attribute) => ({ name: attribute.name.trim(), values: attribute.values.map((value) => value.trim()).filter(Boolean) })),
        customization,
        seo: { ...(seoTitle.trim() ? { title: seoTitle.trim() } : {}), ...(seoDescription.trim() ? { description: seoDescription.trim() } : {}), keywords: seoKeywords.split(",").map((value) => value.trim()).filter(Boolean), ...(canonicalUrl.trim() ? { canonicalUrl: canonicalUrl.trim() } : {}) },
        status,
        tags: tags.split(",").map((value) => value.trim()).filter(Boolean),
        isAvailable,
        isFeatured,
      };

      setSubmitStage(isEdit ? "Updating product..." : "Creating product...");
      if (isEdit && productMongoId) {
        await updateProduct(productMongoId, payload, token);
        const oldVariantImagePaths = [...new Set(replacedVariantImageUrls.map(getFirebaseImagePath).filter((path): path is string => Boolean(path)))];
        if (oldVariantImagePaths.length) {
          setSubmitStage("Removing replaced images...");
          await Promise.all(oldVariantImagePaths.map((path) => deleteProductImage(path, token)));
        }
      }
      else {
        if (!createProductId || !/^[A-Za-z0-9]{10}$/.test(createProductId)) {
          throw new Error("Unable to generate a valid internal product ID.");
        }
        await createProduct({ ...payload, productId: createProductId }, token);
      }
      pendingImages.forEach((image) => URL.revokeObjectURL(image.previewUrl));
      variantPreviewUrls.current.forEach((previewUrl) => URL.revokeObjectURL(previewUrl));
      variantPreviewUrls.current.clear();
      router.replace("/products");
    } catch (error) {
      const productError = getProductError(error);
      if (productError?.code === "UNAUTHORIZED") {
        clearStoredAuth();
        dispatch(clearCredentials());
        router.replace("/login");
      }
      setFormError(productError ? getSubmitError(error) : error instanceof Error ? error.message : getSubmitError(error));
      setSubmitting(false);
      setSubmitStage(null);
    }
  }

  if (loading) return <Card className="text-center text-sm text-muted">Loading product...</Card>;
  if (loadError) return <Card className="text-center"><p className="text-sm font-medium text-danger">{loadError}</p><Link href="/products" className="mt-4 inline-block text-sm font-medium text-primary hover:underline">Back to products</Link></Card>;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {formError && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-danger">{formError}</p>}
      <Section title="Basic Information">
        <div className="grid gap-4 sm:grid-cols-2"><Input id="product-name" label="Product Name" required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} /><Input id="product-slug" label="Slug" required maxLength={220} value={slug} onChange={(event) => setSlug(event.target.value)} /></div>
        <div className="mt-4"><Input id="short-description" label="Short Description" maxLength={500} value={shortDescription} onChange={(event) => setShortDescription(event.target.value)} /></div>
        <div className="mt-4"><FieldLabel htmlFor="long-description">Long Description</FieldLabel><textarea id="long-description" rows={5} className={fieldClass} value={longDescription} onChange={(event) => setLongDescription(event.target.value)} /></div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2"><div><FieldLabel htmlFor="category">Category</FieldLabel><select id="category" required disabled={categoriesLoading || categoriesError} className={fieldClass} value={category} onChange={(event) => setCategory(event.target.value)}><option value="">{categoriesLoading ? "Loading categories..." : "Select a category"}</option>{categories.map((item) => <option key={item._id} value={item._id}>{item.name}{item.isActive ? "" : " (Inactive)"}</option>)}</select>{categoriesError && <p className="mt-1.5 text-xs text-danger">Unable to load categories. Reload the page to try again.</p>}</div><Input id="tags" label="Tags" helperText="Separate multiple tags with commas." value={tags} onChange={(event) => setTags(event.target.value)} /></div>
      </Section>

      <Section title="Images" description="JPG, PNG, GIF, or WEBP. Up to 20 new images, 10 MB each.">
        {existingImages.length > 0 && <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{existingImages.map((image, index) => <div key={image.url} className="relative"><Image unoptimized src={image.url} alt={image.altText || name} width={160} height={120} className="h-28 w-full rounded-md border border-border object-cover" /><input aria-label={`Alt text for existing image ${index + 1}`} placeholder="Alt text" className={`${fieldClass} mt-2`} value={image.altText ?? ""} onChange={(event) => setExistingImages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, altText: event.target.value } : item))} /><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={index === 0} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => setExistingImages((current) => moveImage(current, index, -1))}>Earlier</button><button type="button" disabled={index === existingImages.length - 1} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => setExistingImages((current) => moveImage(current, index, 1))}>Later</button><button type="button" className="text-xs font-medium text-danger" onClick={() => { setRemovedImages((current) => [...current, image]); setExistingImages((current) => current.filter((_, imageIndex) => imageIndex !== index)); }}>Remove</button></div></div>)}</div>}
        {pendingImages.length > 0 && <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{pendingImages.map((image, index) => <div key={`${image.file.name}-${index}`}><Image unoptimized src={image.previewUrl} alt={image.file.name} width={160} height={120} className="h-28 w-full rounded-md border border-border object-cover" /><p className="mt-1 truncate text-xs text-muted">{image.file.name}</p><input aria-label={`Alt text for new image ${index + 1}`} placeholder="Alt text" className={`${fieldClass} mt-2`} value={image.altText} onChange={(event) => setPendingImages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, altText: event.target.value } : item))} /><div className="mt-2 flex flex-wrap gap-2"><button type="button" disabled={index === 0} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => setPendingImages((current) => moveImage(current, index, -1))}>Earlier</button><button type="button" disabled={index === pendingImages.length - 1} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => setPendingImages((current) => moveImage(current, index, 1))}>Later</button><button type="button" className="text-xs font-medium text-danger" onClick={() => removePendingImage(index)}>Remove</button></div></div>)}</div>}
        <input type="file" multiple accept={imageAccept} className="block w-full text-sm disabled:cursor-not-allowed disabled:opacity-50 file:mr-4 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:font-medium" onChange={(event) => { selectImages(event.target.files); event.currentTarget.value = ""; }} />
        {imageError && <p className="mt-2 text-sm text-danger">{imageError}</p>}
        {submitStage?.includes("images") && <p className="mt-2 text-sm text-muted">{submitStage}</p>}
      </Section>

      <Section title="Pricing"><div className="max-w-sm"><Input id="pricing" type="number" min="0" step="any" label="Product Price" required value={pricing} onChange={(event) => setPricing(event.target.value)} /></div></Section>

      <Section title="Variants" description="Add simple purchasable options when needed.">
        <div className="space-y-4">{variants.map((variant, index) =>
          <Card key={index} className="bg-background">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input id={`variant-sku-${index}`} label="SKU" required value={variant.sku} onChange={(event) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, sku: event.target.value } : item))} />
              <Input id={`variant-name-${index}`} label="Name" required value={variant.name} onChange={(event) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} />
              <Input id={`variant-price-${index}`} type="number" min="0" step="any" label="Price" value={variant.price} onChange={(event) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, price: event.target.value } : item))} />
              <label className="flex items-center gap-2 pt-7 text-sm"><input type="checkbox" checked={variant.isActive} onChange={(event) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, isActive: event.target.checked } : item))} />Active</label></div>
            <div className="mt-4">
              <p className="mb-1.5 text-sm font-medium">Variant Image</p>
              {(variant.previewUrl || variant.imageUrl) && <div className="flex flex-wrap items-end gap-3">
                <div>
                  <Image unoptimized src={variant.previewUrl || variant.imageUrl} alt={variant.pendingImage?.name || variant.name || `Variant ${index + 1}`} width={160} height={120} className="h-28 w-40 rounded-md border border-border object-cover" />
                  <p className="mt-1 text-xs text-muted">{variant.pendingImage ? "New image preview" : "Current image"}</p>
                </div>
                {variant.pendingImage && variant.imageUrl && <p className="max-w-xs pb-1 text-xs text-muted">The current image will be preserved until you save.</p>}
              </div>}
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <input id={`variant-image-${index}`} type="file" accept={imageAccept} disabled={submitting} className="sr-only" onChange={(event) => { selectVariantImage(index, event.target.files); event.currentTarget.value = ""; }} />
                <label htmlFor={`variant-image-${index}`} aria-disabled={submitting} className={`inline-flex min-h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold ${submitting ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>{variant.previewUrl || variant.imageUrl ? "Replace Image" : "Select Image"}</label>
                {variant.pendingImage && <button type="button" disabled={submitting} className="text-sm font-medium text-danger disabled:cursor-not-allowed disabled:opacity-50" onClick={() => removePendingVariantImage(index)}>Remove</button>}
              </div>
              {variant.imageError && <p role="alert" className="mt-2 text-sm text-danger">{variant.imageError}</p>}
            </div>
            <div className="mt-4 space-y-2"><p className="text-sm font-medium">Variant Attributes</p>{variant.attributes.map((attribute, attributeIndex) => <div key={attributeIndex} className="flex gap-2"><input aria-label="Attribute name" placeholder="Color" className={fieldClass} value={attribute.key} onChange={(event) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, attributes: item.attributes.map((entry, entryIndex) => entryIndex === attributeIndex ? { ...entry, key: event.target.value } : entry) } : item))} /><input aria-label="Attribute value" placeholder="Red" className={fieldClass} value={attribute.value} onChange={(event) => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, attributes: item.attributes.map((entry, entryIndex) => entryIndex === attributeIndex ? { ...entry, value: event.target.value } : entry) } : item))} /><button type="button" className="text-sm text-danger" onClick={() => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, attributes: item.attributes.filter((_, entryIndex) => entryIndex !== attributeIndex) } : item))}>Remove</button></div>)}<button type="button" className="text-sm font-medium text-primary" onClick={() => setVariants((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, attributes: [...item.attributes, { key: "", value: "" }] } : item))}>+ Add attribute pair</button></div>
            <button type="button" className="mt-4 text-sm font-medium text-danger" onClick={() => setVariants((current) => {
              const removedVariant = current[index];
              if (removedVariant.previewUrl) {
                URL.revokeObjectURL(removedVariant.previewUrl);
                variantPreviewUrls.current.delete(removedVariant.previewUrl);
              }
              return current.filter((_, itemIndex) => itemIndex !== index);
            })}>Remove variant</button></Card>)}</div>
        <Button type="button" variant="secondary" className="mt-4" onClick={addVariant}>Add Variant</Button>
      </Section>

      <Section title="Attributes"><div className="space-y-3">{attributes.map((attribute, index) => <div key={index} className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"><input aria-label="Attribute name" placeholder="Material" className={fieldClass} value={attribute.name} onChange={(event) => setAttributes((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} /><input aria-label="Attribute values" placeholder="Cotton, Silk, Wool" className={fieldClass} value={attribute.values.join(", ")} onChange={(event) => setAttributes((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, values: event.target.value.split(",") } : item))} /><button type="button" className="text-sm text-danger" onClick={() => setAttributes((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></div>)}</div><Button type="button" variant="secondary" className="mt-4" onClick={() => setAttributes((current) => [...current, { name: "", values: [] }])}>Add Attribute</Button></Section>

      <Section title="Product Features"><div className="grid gap-4 sm:grid-cols-3"><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={customization.text} onChange={(event) => setCustomization((current) => ({ ...current, text: event.target.checked }))} />Custom Message / Text</label><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={customization.images} onChange={(event) => setCustomization((current) => ({ ...current, images: event.target.checked }))} />Image Upload</label><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={customization.spotifyLink} onChange={(event) => setCustomization((current) => ({ ...current, spotifyLink: event.target.checked }))} />Spotify Link</label></div></Section>

      <Section title="SEO"><div className="grid gap-4 sm:grid-cols-2"><Input id="seo-title" label="SEO Title" maxLength={70} value={seoTitle} onChange={(event) => setSeoTitle(event.target.value)} /><Input id="canonical-url" label="Canonical URL" value={canonicalUrl} onChange={(event) => setCanonicalUrl(event.target.value)} /></div><div className="mt-4"><FieldLabel htmlFor="seo-description">SEO Description</FieldLabel><textarea id="seo-description" rows={3} maxLength={170} className={fieldClass} value={seoDescription} onChange={(event) => setSeoDescription(event.target.value)} /></div><div className="mt-4"><Input id="seo-keywords" label="SEO Keywords" helperText="Separate keywords with commas." value={seoKeywords} onChange={(event) => setSeoKeywords(event.target.value)} /></div></Section>

      <Section title="Publishing"><div className="grid gap-4 sm:grid-cols-3"><div><FieldLabel htmlFor="status">Status</FieldLabel><select id="status" className={fieldClass} value={status} onChange={(event) => setStatus(event.target.value as ProductStatus)}>{statuses.map((item) => <option key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</option>)}</select></div><label className="flex items-center gap-2 pt-7 text-sm font-medium"><input type="checkbox" checked={isAvailable} onChange={(event) => setIsAvailable(event.target.checked)} />Is Available</label><label className="flex items-center gap-2 pt-7 text-sm font-medium"><input type="checkbox" checked={isFeatured} onChange={(event) => setIsFeatured(event.target.checked)} />Is Featured</label></div></Section>

      <div className="sticky bottom-0 flex items-center justify-end gap-3 border-t border-border bg-background/95 py-4"><Link href="/products" className="inline-flex min-h-10 items-center rounded-md border border-border bg-surface px-4 text-sm font-semibold">Cancel</Link><Button type="submit" disabled={submitting}>{submitting ? submitStage ?? "Saving..." : isEdit ? "Save Changes" : "Create Product"}</Button></div>
    </form>
  );
}
