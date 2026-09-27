"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { HamperImage } from "@/lib/api/hampers";

export type PendingHamperImage = {
  file: File;
  previewUrl: string;
  altText: string;
};

type HamperImagesProps = {
  hamperName: string;
  existingImages: HamperImage[];
  pendingImages: PendingHamperImage[];
  disabled?: boolean;
  onExistingImagesChange: (images: HamperImage[]) => void;
  onRemoveExisting: (image: HamperImage) => void;
  onPendingImagesChange: (images: PendingHamperImage[]) => void;
};

const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const imageAccept = ".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp";
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const allowedImageExtensions = new Set(["jpg", "jpeg", "png", "gif", "webp"]);
const maxImageSize = 10 * 1024 * 1024;

function validateImageFiles(files: File[]) {
  if (files.some((file) => !allowedImageTypes.has(file.type) || !allowedImageExtensions.has(file.name.split(".").pop()?.toLowerCase() ?? ""))) {
    return "Only JPG, JPEG, PNG, GIF, and WEBP images are allowed.";
  }
  if (files.some((file) => file.size > maxImageSize)) return "Each image must be 10 MB or smaller.";
  return null;
}

function moveItem<T>(items: T[], index: number, direction: -1 | 1) {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= items.length) return items;
  const next = [...items];
  [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
  return next;
}

export function HamperImages({
  hamperName,
  existingImages,
  pendingImages,
  disabled = false,
  onExistingImagesChange,
  onRemoveExisting,
  onPendingImagesChange,
}: HamperImagesProps) {
  const [error, setError] = useState<string | null>(null);
  const previewUrls = useRef(new Set<string>());

  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function selectImages(files: FileList | null) {
    if (!files) return;
    const selected = Array.from(files);
    if (existingImages.length + pendingImages.length + selected.length > 20) {
      setError("Maximum 20 images allowed.");
      return;
    }
    const validationError = validateImageFiles(selected);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    const next = selected.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrls.current.add(previewUrl);
      return { file, previewUrl, altText: hamperName.trim() };
    });
    onPendingImagesChange([...pendingImages, ...next]);
  }

  function removePending(index: number) {
    const removed = pendingImages[index];
    URL.revokeObjectURL(removed.previewUrl);
    previewUrls.current.delete(removed.previewUrl);
    onPendingImagesChange(pendingImages.filter((_, itemIndex) => itemIndex !== index));
  }

  return (
    <div>
      {existingImages.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {existingImages.map((image, index) => (
            <div key={image.url}>
              <Image unoptimized src={image.url} alt={image.altText || hamperName} width={160} height={120} className="h-28 w-full rounded-md border border-border object-cover" />
              <input
                aria-label={`Alt text for existing image ${index + 1}`}
                placeholder="Alt text"
                disabled={disabled}
                className={`${fieldClass} mt-2`}
                value={image.altText ?? ""}
                onChange={(event) => onExistingImagesChange(existingImages.map((item, itemIndex) => itemIndex === index ? { ...item, altText: event.target.value } : item))}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={disabled || index === 0} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => onExistingImagesChange(moveItem(existingImages, index, -1))}>Earlier</button>
                <button type="button" disabled={disabled || index === existingImages.length - 1} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => onExistingImagesChange(moveItem(existingImages, index, 1))}>Later</button>
                <button type="button" disabled={disabled} className="text-xs font-medium text-danger disabled:opacity-50" onClick={() => onRemoveExisting(image)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {pendingImages.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {pendingImages.map((image, index) => (
            <div key={image.previewUrl}>
              <Image unoptimized src={image.previewUrl} alt={image.file.name} width={160} height={120} className="h-28 w-full rounded-md border border-border object-cover" />
              <p className="mt-1 truncate text-xs text-muted">{image.file.name}</p>
              <input
                aria-label={`Alt text for new image ${index + 1}`}
                placeholder="Alt text"
                disabled={disabled}
                className={`${fieldClass} mt-2`}
                value={image.altText}
                onChange={(event) => onPendingImagesChange(pendingImages.map((item, itemIndex) => itemIndex === index ? { ...item, altText: event.target.value } : item))}
              />
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" disabled={disabled || index === 0} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => onPendingImagesChange(moveItem(pendingImages, index, -1))}>Earlier</button>
                <button type="button" disabled={disabled || index === pendingImages.length - 1} className="text-xs font-medium text-primary disabled:text-muted" onClick={() => onPendingImagesChange(moveItem(pendingImages, index, 1))}>Later</button>
                <button type="button" disabled={disabled} className="text-xs font-medium text-danger disabled:opacity-50" onClick={() => removePending(index)}>Remove</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <input
        type="file"
        multiple
        accept={imageAccept}
        disabled={disabled}
        className="block w-full text-sm disabled:cursor-not-allowed disabled:opacity-50 file:mr-4 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:font-medium"
        onChange={(event) => {
          selectImages(event.target.files);
          event.currentTarget.value = "";
        }}
      />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
