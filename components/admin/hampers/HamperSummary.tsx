import Image from "next/image";
import { Card } from "@/components/ui/Card";
import type { HamperImage, HamperItem, HamperStatus } from "@/lib/api/hampers";

type HamperSummaryProps = {
  name: string;
  pricing: string;
  status: HamperStatus;
  isAvailable: boolean;
  isFeatured: boolean;
  existingImages: HamperImage[];
  pendingPreviewUrl?: string;
  items: HamperItem[];
};

function formatPrice(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export function HamperSummary({
  name,
  pricing,
  status,
  isAvailable,
  isFeatured,
  existingImages,
  pendingPreviewUrl,
  items,
}: HamperSummaryProps) {
  const primaryImage = [...existingImages].sort((a, b) => a.position - b.position)[0];
  const imageUrl = primaryImage?.url || pendingPreviewUrl;
  const unitCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const contentsValue = items.reduce((sum, item) => sum + item.product.pricing * item.quantity, 0);

  return (
    <Card className="lg:sticky lg:top-24">
      <h2 className="text-lg font-semibold">Live Summary</h2>
      <div className="mt-4 overflow-hidden rounded-lg border border-border bg-background">
        {imageUrl ? (
          <Image unoptimized src={imageUrl} alt="" width={480} height={280} className="h-48 w-full object-cover" />
        ) : (
          <div className="flex h-40 items-center justify-center text-sm text-muted">No hamper image</div>
        )}
        <div className="p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="font-semibold">{name.trim() || "Untitled hamper"}</p>
            <span className="rounded-full bg-gray-100 px-2 py-1 text-xs font-medium capitalize text-muted">{status}</span>
          </div>
          <p className="mt-3 text-2xl font-semibold">{formatPrice(Number(pricing))}</p>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Products</dt><dd>{items.length} unique · {unitCount} total</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Contents value</dt><dd>{formatPrice(contentsValue)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Availability</dt><dd>{isAvailable ? "Available" : "Unavailable"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Featured</dt><dd>{isFeatured ? "Yes" : "No"}</dd></div>
          </dl>
        </div>
      </div>
    </Card>
  );
}
