"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { BlogImage } from "@/lib/api/blogs";

export type PendingBlogImage = {
  file: File;
  previewUrl: string;
};

type BlogImageUploadProps = {
  title: string;
  image: BlogImage | null;
  pendingImage: PendingBlogImage | null;
  altText: string;
  disabled?: boolean;
  onPendingImageChange: (image: PendingBlogImage | null) => void;
  onAltTextChange: (value: string) => void;
};

const fieldClass = "min-h-10 w-full rounded-md border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";
const imageAccept = ".jpg,.jpeg,.png,.gif,.webp,image/jpeg,image/png,image/gif,image/webp";
const allowedImageTypes = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);
const allowedImageExtensions = new Set(["jpg", "jpeg", "png", "gif", "webp"]);
const maxImageSize = 10 * 1024 * 1024;

export function BlogImageUpload({
  title,
  image,
  pendingImage,
  altText,
  disabled = false,
  onPendingImageChange,
  onAltTextChange,
}: BlogImageUploadProps) {
  const [error, setError] = useState<string | null>(null);
  const ownedPreviewUrl = useRef<string | null>(null);

  useEffect(() => () => {
    if (ownedPreviewUrl.current) URL.revokeObjectURL(ownedPreviewUrl.current);
  }, []);

  function selectImage(file?: File) {
    if (!file) return;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!allowedImageTypes.has(file.type) || !allowedImageExtensions.has(extension)) {
      setError("Only JPG, JPEG, PNG, GIF, and WEBP images are allowed.");
      return;
    }
    if (file.size > maxImageSize) {
      setError("The cover image must be 10 MB or smaller.");
      return;
    }
    if (ownedPreviewUrl.current) URL.revokeObjectURL(ownedPreviewUrl.current);
    const previewUrl = URL.createObjectURL(file);
    ownedPreviewUrl.current = previewUrl;
    setError(null);
    onPendingImageChange({ file, previewUrl });
    if (!altText.trim()) onAltTextChange(title.trim());
  }

  function removePending() {
    if (ownedPreviewUrl.current) URL.revokeObjectURL(ownedPreviewUrl.current);
    ownedPreviewUrl.current = null;
    onPendingImageChange(null);
  }

  const previewUrl = pendingImage?.previewUrl ?? image?.url;

  return (
    <div>
      {previewUrl && (
        <div className="mb-4 max-w-xl">
          <Image
            unoptimized
            src={previewUrl}
            alt={altText || title || "Blog cover preview"}
            width={720}
            height={405}
            className="aspect-video w-full rounded-lg border border-border object-cover"
          />
          {pendingImage && (
            <button type="button" disabled={disabled} className="mt-2 text-sm font-medium text-danger hover:underline disabled:opacity-50" onClick={removePending}>
              Use current image
            </button>
          )}
        </div>
      )}
      <label className="mb-1.5 block text-sm font-medium" htmlFor="blog-cover-file">
        {previewUrl ? "Replace Cover Image" : "Cover Image"}
      </label>
      <input
        id="blog-cover-file"
        type="file"
        accept={imageAccept}
        disabled={disabled}
        className="block w-full text-sm disabled:cursor-not-allowed disabled:opacity-50 file:mr-4 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2 file:font-medium"
        onChange={(event) => {
          selectImage(event.target.files?.[0]);
          event.currentTarget.value = "";
        }}
      />
      {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
      <div className="mt-4">
        <label htmlFor="blog-cover-alt" className="mb-1.5 block text-sm font-medium">Alt Text</label>
        <input
          id="blog-cover-alt"
          className={fieldClass}
          disabled={disabled}
          value={altText}
          onChange={(event) => onAltTextChange(event.target.value)}
          placeholder="Describe the image for accessibility"
        />
      </div>
    </div>
  );
}
