"use client";

import Image from "next/image";
import { Input } from "@/components/ui/Input";
import type { HamperItem } from "@/lib/api/hampers";

type HamperProductCardProps = {
  item: HamperItem;
  index: number;
  disabled?: boolean;
  onChange: (item: HamperItem) => void;
  onRemove: () => void;
};

function primaryImage(item: HamperItem) {
  return [...item.product.images].sort((a, b) => a.position - b.position)[0];
}

export function HamperProductCard({
  item,
  index,
  disabled = false,
  onChange,
  onRemove,
}: HamperProductCardProps) {
  const image = primaryImage(item);
  const updateCustomization = (key: keyof HamperItem["customization"], value: boolean) => {
    onChange({
      ...item,
      customization: { ...item.customization, [key]: value },
    });
  };

  return (
    <article className="rounded-lg border border-border bg-background p-4">
      <div className="flex items-start gap-3">
        {image ? (
          <Image
            unoptimized
            src={image.url}
            alt={image.altText || item.product.name}
            width={64}
            height={64}
            className="size-16 shrink-0 rounded-md border border-border object-cover"
          />
        ) : (
          <div className="flex size-16 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-[10px] text-muted">
            No image
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{item.product.name}</p>
          <p className="mt-0.5 text-xs text-muted">
            {item.product.sku ? `SKU: ${item.product.sku} · ` : ""}
            ID: {item.product.productId}
          </p>
          {!item.product.isAvailable && (
            <p className="mt-1 text-xs font-medium text-warning">Currently unavailable</p>
          )}
        </div>
        <button
          type="button"
          disabled={disabled}
          className="text-sm font-medium text-danger disabled:cursor-not-allowed disabled:opacity-50"
          onClick={onRemove}
        >
          Remove
        </button>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[10rem_1fr]">
        <Input
          id={`hamper-product-quantity-${index}`}
          label="Quantity"
          type="number"
          min={1}
          step={1}
          required
          disabled={disabled}
          value={item.quantity}
          onChange={(event) => {
            const quantity = Number(event.target.value);
            onChange({ ...item, quantity: Number.isInteger(quantity) ? quantity : 1 });
          }}
        />
        <fieldset disabled={disabled}>
          <legend className="mb-2 text-sm font-medium">Customer customization</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.customization.text}
                onChange={(event) => updateCustomization("text", event.target.checked)}
              />
              Text
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.customization.images}
                onChange={(event) => updateCustomization("images", event.target.checked)}
              />
              Images
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={item.customization.spotifyLink}
                onChange={(event) => updateCustomization("spotifyLink", event.target.checked)}
              />
              Spotify link
            </label>
          </div>
        </fieldset>
      </div>
    </article>
  );
}
