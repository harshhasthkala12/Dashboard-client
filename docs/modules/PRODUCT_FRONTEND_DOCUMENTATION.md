# Product Frontend Module Documentation

> **Application inspected:** Harsh Hasthkala Dashboard (`client`)  
> **Implementation baseline:** commit `67d61396e832b77f6571e2c75f1f2432fd498cf8` (2026-09-12), inspected 2026-09-15  
> **Stack:** Next.js 16.3.1 App Router, React 19.2.8, TypeScript (strict), Tailwind CSS v4, Redux Toolkit  
> **Source of truth:** the files in this repository, not an assumed storefront implementation

## Scope clarification

The supplied product context describes a customer-facing storefront and a local-storage cart. The inspected workspace is instead an **authenticated administration dashboard**. The Product module manages catalog records; it does not render a shopper-facing product detail page and does not implement a cart.

| Requested concept | Actual repository implementation |
|---|---|
| Customer product list | Authenticated administrative list at `/products` |
| `/products/[slug]` detail page | Not implemented |
| Product create/edit | Implemented at `/products/new` and `/products/[id]/edit` |
| Product variants | Created and edited in `ProductForm`; selectable in the manual-order workflow |
| Firebase images | URLs are received from the backend upload API and rendered with `next/image`; no Firebase client SDK is installed |
| Cart in `localStorage` | Not implemented; `localStorage` stores only admin authentication data |
| Product SEO rendering | Product SEO values are editable data, but no Product route consumes them as Next.js metadata |

This document therefore describes the real admin Product module and marks storefront-only requirements as absent or as future recommendations.

---

## 1. Module Overview

### Purpose

The Product module lets an authenticated administrator:

- list, search, filter, sort, and paginate products;
- create, edit, and delete products;
- manage main images and per-variant images;
- manage variants, descriptive attributes, customization flags, price, tags, SEO fields, status, availability, and featured state; and
- view total and active Product counts on the dashboard.

The Product API model is also reused by the manual-order screen so an administrator can search for a Product, select an active variant, and seed an order item's price and image.

### Primary user journey

1. `AuthSessionProvider` restores and verifies the administrator token from `localStorage`.
2. `AuthBoundary` permits access or redirects to `/login`.
3. The administrator opens `/products` from the dashboard sidebar.
4. `ProductsList` reads the URL query, loads categories and products from the REST API, and renders mobile cards or a desktop table.
5. The administrator can change query controls, paginate, open create/edit, or confirm deletion.
6. `ProductForm` validates and transforms controlled form state, coordinates image API operations, writes the Product, and returns to `/products`.

### Backend integration

All browser-side Product requests go through `lib/api/products.ts` and the shared `apiRequest` transport. The transport builds an absolute URL from the required public environment variable `NEXT_PUBLIC_API_URL`, sends the Redux-held bearer token, serializes JSON or passes `FormData`, parses the response, and throws `ApiError` for non-2xx responses. Product success envelopes are unwrapped from `{ success, timestamp, data }`.

The frontend does not import a Firebase SDK. Image upload and deletion are REST operations; the returned Firebase Storage download URLs are stored in Product payloads and rendered directly.

### Rendering strategy

| Layer | Rendering mode | Reason/effect |
|---|---|---|
| `app/products/page.tsx` | Server Component | Static route composition; wraps the interactive list in Suspense. |
| `app/products/new/page.tsx` | Server Component | Static shell around the client form. |
| `app/products/[id]/edit/page.tsx` | Async Server Component | Awaits the dynamic `id` route parameter and passes it to the client form. |
| `AuthBoundary`, `DashboardShell` | Client Components | Depend on Redux, effects, router navigation, and mobile menu state. |
| `ProductsList`, `ProductForm`, `ProductStats` | Client Components | Fetch in `useEffect` and own interactive state. |
| Product data | Client-fetched | There is no server-side Product fetch, static generation, ISR, or Product fetch cache. |

```mermaid
flowchart TD
    Browser["Browser"] --> Root["app/layout.tsx\nServer Component"]
    Root --> Providers["ReduxProvider + AuthSessionProvider\nClient Components"]
    Providers --> Boundary["AuthBoundary"]
    Boundary -->|authenticated| Shell["DashboardShell"]
    Boundary -->|not authenticated| Login["/login"]
    Shell --> Routes["Product route Server Components"]
    Routes --> List["ProductsList"]
    Routes --> Form["ProductForm"]
    List --> ProductService["lib/api/products.ts"]
    Form --> ProductService
    List --> CategoryService["lib/api/categories.ts"]
    Form --> CategoryService
    ProductService --> Transport["apiRequest"]
    CategoryService --> Transport
    Transport --> API["NestJS REST API at NEXT_PUBLIC_API_URL"]
    API -. "image URLs / upload results" .-> Firebase["Firebase Storage URLs"]
    Firebase -. "unoptimized image request" .-> Browser
```

---

## 2. Folder Structure

### Product-related tree

The tree includes core Product files, required shared infrastructure, and direct cross-module consumers.

```text
client/
├── app/
│   ├── globals.css
│   ├── layout.tsx
│   ├── page.tsx
│   └── products/
│       ├── page.tsx
│       ├── new/
│       │   └── page.tsx
│       └── [id]/
│           └── edit/
│               └── page.tsx
├── components/
│   ├── auth/
│   │   ├── AuthBoundary.tsx
│   │   └── AuthSessionProvider.tsx
│   ├── dashboard/
│   │   └── ProductStats.tsx
│   ├── layout/
│   │   ├── DashboardShell.tsx
│   │   ├── Header.tsx
│   │   └── Sidebar.tsx
│   ├── orders/
│   │   ├── ManualOrderItem.tsx
│   │   └── ManualOrderModal.tsx
│   ├── products/
│   │   ├── ProductForm.tsx
│   │   └── ProductsList.tsx
│   └── ui/
│       ├── Button.tsx
│       ├── Card.tsx
│       └── Input.tsx
├── lib/
│   ├── api/
│   │   ├── categories.ts
│   │   ├── client.ts
│   │   ├── config.ts
│   │   └── products.ts
│   ├── auth/
│   │   └── storage.ts
│   └── utils/
│       ├── manual-order.ts
│       └── product-id.ts
├── store/
│   ├── hooks.ts
│   ├── index.ts
│   ├── provider.tsx
│   └── slices/
│       └── authSlice.ts
├── .env.example
└── next.config.ts
```

There are no Product-specific `hooks/`, `services/`, or `types/` directories. Product service functions and domain types are colocated in `lib/api/products.ts`; component-only helpers and form types are colocated with their components.

### File responsibilities

| File | Purpose and responsibility | Principal dependencies | Used by |
|---|---|---|---|
| `app/products/page.tsx` | Composes the authenticated listing page, Add Product link, and list Suspense fallback. | `Link`, `Suspense`, `AuthBoundary`, `DashboardShell`, `ProductsList` | Route `/products` |
| `app/products/new/page.tsx` | Composes the create heading and an unkeyed `ProductForm`. | Auth/layout components, `ProductForm` | Route `/products/new` |
| `app/products/[id]/edit/page.tsx` | Awaits `params.id` and passes the Mongo identifier as `productMongoId`. | Auth/layout components, `ProductForm` | Route `/products/[id]/edit` |
| `components/products/ProductsList.tsx` | Owns URL parsing, filter draft, list/category fetches, result layouts, pagination, empty/error states, and delete dialog. | Next router/search params/Image/Link, React state/effects, Product and Category APIs, Redux auth, UI Button | `/products` |
| `components/products/ProductForm.tsx` | Owns create/edit loading, all controlled Product fields, validation, image previews/order/upload/deletion, payload transformation, submission, and redirect. | Next router/Image/Link, React state/effects/ref, Product and Category APIs, Product ID utilities, Redux auth, UI primitives | New and edit routes |
| `components/dashboard/ProductStats.tsx` | Loads and renders total/active Product counts and handles unauthorized/error states. | Product API, Redux auth, router, `Card` | `app/page.tsx` dashboard |
| `components/orders/ManualOrderItem.tsx` | Direct cross-module consumer: debounced Product search and manual-order variant selection. | `getProducts`, `Product`, `next/image`, manual-order utilities, UI primitives | `ManualOrderModal` |
| `components/orders/ManualOrderModal.tsx` | Renders one `ManualOrderItem` per order line. Product behavior is delegated to the item component. | Manual-order state and order API/UI | Orders workflow |
| `lib/api/products.ts` | Defines Product contracts, unwraps canonical responses, recognizes Product errors, and exposes all Product REST functions. | Shared `apiRequest`, `ApiError` | Product list/form/stats, manual-order item, manual-order utility |
| `lib/api/categories.ts` | Supplies category IDs/names for list labels, filters, and form selection. | Shared `apiRequest` | Product list/form and Category module |
| `lib/api/client.ts` | Shared fetch transport: URL construction, headers, bearer auth, JSON/FormData handling, response parsing, `ApiError`. | `API_BASE_URL`, browser `fetch` | All API modules |
| `lib/api/config.ts` | Requires and normalizes `NEXT_PUBLIC_API_URL`. | `process.env` | Shared API client |
| `lib/utils/product-id.ts` | Generates the 10-character create ID and extracts a safe `product_images/...` path from a Firebase URL. | Web Crypto and URL APIs | `ProductForm` |
| `lib/utils/manual-order.ts` | Stores selected `Product` objects in manual-order item state and converts Product/variant data into order line payloads. | Product type, order API types | Manual-order components |
| `components/auth/AuthSessionProvider.tsx` | Restores/verifies auth before Product clients can obtain a token. | auth API/storage, Redux | `ReduxProvider` |
| `components/auth/AuthBoundary.tsx` | Protects each Product route and redirects unauthenticated users. | initialization context, Redux, router | All Product pages |
| `components/layout/DashboardShell.tsx` | Provides header/sidebar layout, responsive menu state, and logout. | Redux auth/storage, router, `Header`, `Sidebar` | All Product pages |
| `components/layout/Sidebar.tsx` | Provides the `/products` navigation entry and active-route styling. | pathname, `Link`, brand logo | `DashboardShell` |
| `components/layout/Header.tsx` | Shows admin identity and logout in the shell. Its `title` prop is declared but currently not rendered. | Shared layout props | `DashboardShell` |
| `components/ui/Button.tsx` | Shared primary/secondary button with native button props and focus/disabled styling. | React types, Tailwind classes | Product list/form/stats error UI |
| `components/ui/Card.tsx` | Shared bordered surface wrapper. | React types, Tailwind classes | Form sections, load errors, dashboard stats |
| `components/ui/Input.tsx` | Shared labelled input with helper/error associations and native input props. | React types, Tailwind classes | Product form and manual order |
| `store/index.ts`, `store/hooks.ts` | Configure the auth-only Redux store and typed hooks. | Redux Toolkit, React Redux | All Product clients requiring a token |
| `store/provider.tsx`, `store/slices/authSlice.ts` | Install Redux/auth initialization and hold token/email/authenticated state. | Redux, auth provider | Root layout and Product client consumers |
| `lib/auth/storage.ts` | Persists/removes `admin_access_token` and `admin_email`. | Browser `localStorage` | Auth initialization and Product unauthorized handlers |
| `app/layout.tsx` | Installs providers, Geist font, and global dashboard metadata. | Next metadata/font, Redux provider | Entire application |
| `app/page.tsx` | Renders `ProductStats` on the dashboard. | Auth/layout/stats components | Route `/` |
| `app/globals.css` | Imports Tailwind v4 and defines the color tokens used throughout Product UI. | Tailwind CSS v4 | Root layout |
| `.env.example` | Declares `NEXT_PUBLIC_API_URL`; `BACKEND_URL` exists but Product browser calls do not use it. | Runtime environment | Developer setup |
| `next.config.ts` | Empty Next config; notably contains no image `remotePatterns`. | Next.js | Build/runtime |

---

## 3. Routing

| Route | Route file | Parameter/query input | Behavior |
|---|---|---|---|
| `/products` | `app/products/page.tsx` | Optional list query parameters | Authenticated Product administration list. |
| `/products/new` | `app/products/new/page.tsx` | None | Empty `ProductForm` in create mode. |
| `/products/[id]/edit` | `app/products/[id]/edit/page.tsx` | Dynamic `id` | Edit form for a backend Product `_id`. |
| `/` | `app/page.tsx` | None | Dashboard route containing Product statistics; related but not a Product CRUD route. |

### Dynamic routing and navigation

- `[id]` is a Mongo Product identifier passed directly to `getProduct`; it is **not** the `slug` or generated `productId`.
- The route page awaits `params: Promise<{ id: string }>` as required by the current App Router typing.
- Result Edit links use `/products/${product._id}/edit`.
- Add Product links use `/products/new`.
- Successful create/edit uses `router.replace('/products')`, removing the form route from the history entry.
- Cancel and load-error recovery use normal links back to `/products`.
- Query changes and pagination use `router.push`, so they remain in browser history.
- Unknown or malformed IDs are sent encoded to the API; a canonical `PRODUCT_NOT_FOUND` becomes an inline “Product not found.” state. The route does not call Next.js `notFound()`.

### Listing URL parameters

`page`, `limit`, `search`, `category`, `status`, `isAvailable`, `isFeatured`, `minPrice`, `maxPrice`, `sortBy`, and `sortOrder` are supported. See [Section 11](#11-filter-system) for validation and examples.

### Metadata and SEO behavior

No Product route exports `metadata` or `generateMetadata`. All routes inherit:

```ts
export const metadata: Metadata = {
  title: "Harsh Hasthkala Dashboard",
  description: "Internal administration panel",
};
```

There is no `/products/[slug]`, canonical link generation, Open Graph data, structured data, Product sitemap behavior, route-level `loading.tsx`, or route-level `error.tsx`. The editable Product `seo` object is catalog data sent to the backend, not metadata rendered by this dashboard.

---

## 4. Component Architecture

```mermaid
flowchart TD
    Layout["RootLayout"] --> Provider["ReduxProvider"]
    Provider --> Session["AuthSessionProvider"]
    Session --> Page["Product route page"]
    Page --> Boundary["AuthBoundary"]
    Boundary --> Shell["DashboardShell"]
    Shell --> Header["Header"]
    Shell --> Sidebar["Sidebar"]
    Shell --> List["ProductsList"]
    Shell --> Form["ProductForm"]
    List --> Content["ProductsListContent"]
    Content --> Results["ProductResults"]
    Results --> Thumb["ProductThumbnail"]
    Results --> Badge["StatusBadge"]
    Content --> Pagination["ProductPagination"]
    Content --> Button["Button"]
    Form --> Section["Section"]
    Section --> Card["Card"]
    Form --> FieldLabel["FieldLabel"]
    Form --> Input["Input"]
    Form --> Button
    Dashboard["Dashboard page"] --> Stats["ProductStats"]
    OrderModal["ManualOrderModal"] --> OrderItem["ManualOrderItem"]
    OrderItem --> ListAPI["getProducts"]
```

### Product components

| Component | Props | Internal state/responsibility | Reusability and render location |
|---|---|---|---|
| `ProductsList` | None | Reads `useSearchParams`, sanitizes the query, and keys the inner component with the serialized URL. | Product-specific; rendered once by `/products`. |
| `ProductsListContent` | `query: ProductQueryParams` | Filter draft, results, categories, loading/errors, reload count, delete target/progress/message; loads and mutates data. | File-private; remounted for each serialized query. |
| `ProductResults` | `products`, `categoryNames`, `loading`, `onDelete` | Renders mobile cards and desktop table; emits the selected Product for deletion. | File-private, Product-specific. |
| `ProductThumbnail` | `product`, optional `size = 48` | Chooses the image with the lowest `position`; renders a “No image” fallback. | File-private; used in both list layouts. CSS fixes visual size to 48 px even if another `size` prop is passed. |
| `StatusBadge` | `status: ProductStatus` | Maps status to text and color. | File-private; used in cards/table. |
| `ProductPagination` | `pagination`, `loading`, `onPage` | Calculates result range and at most five forward page buttons around `page - 2`. | File-private; rendered when total is positive. |
| `ProductForm` | `productMongoId?: string` | Complete create/edit lifecycle and all Product form state. Presence of the prop selects edit mode. | Product-specific; shared by new/edit routes. |
| `Section` | `title`, optional `description`, `children` | Consistent `Card` section heading/wrapper. | File-private; all form sections. |
| `FieldLabel` | `htmlFor`, `children` | Reusable label styling for selects/textareas. | File-private; form only. |
| `ProductStats` | None | Fetches stats from the token and renders two cards or an error card. | Dashboard-specific direct Product consumer. |
| `ManualOrderItem` | `item`, `index`, `token`, `disabled`, `canRemove`, `onChange`, `onRemove` | Debounced Product lookup, selection, active-variant choice, derived subtotal. | Order-specific direct Product consumer. |
| `Preview` | optional `url`, `name` | Renders the chosen Product/variant image or a “No image” tile. | File-private helper inside `ManualOrderItem`. |

### Requested storefront components that do not exist

There is no `ProductCard`, customer `ProductGrid`, `ProductGallery`, storefront `VariantSelector`, standalone `SearchBar`, standalone `FilterPanel`, skeleton component, related-products component, or Product-detail component. Equivalent list/form behaviors are inline in the two Product component files rather than decomposed into these abstractions.

---

## 5. Product Listing Page

### Initial rendering and fetch

1. The Server Component renders `AuthBoundary`, `DashboardShell`, a heading/Add link, and a Suspense boundary.
2. The client boundary verifies auth. Until ready it shows “Checking session...”.
3. `ProductsList` calls `useSearchParams`, parses recognized values, and passes the result to `ProductsListContent`.
4. Once the Redux token exists, categories and products are requested client-side with abort signals.
5. Defaults are `{ page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' }`.

### Product results

| Viewport | Result presentation | Fields/actions |
|---|---|---|
| Below `md` | Stacked cards | Lowest-position thumbnail, name, product ID, category, status, price, availability/featured text, Edit/Delete |
| `md` and above | Horizontally scrollable table (`min-width: 900px`) | Image, Product, Category, Price, Status, Availability, Featured, Actions |

Category names come from a separate category request and are mapped by `_id`; missing matches render “Unknown category”. Price is formatted in INR with `Intl.NumberFormat('en-IN')`.

### Loading, empty, and error states

| Condition | UI |
|---|---|
| Suspense pending | Bordered “Loading products...” panel |
| Initial request pending | Same text treatment from `ProductsListContent` |
| Refresh/query request with prior data | Prior results remain visible at 60% opacity and controls are disabled |
| No unfiltered results | “No products found.” plus Add Product |
| No filtered results | “No products match your current filters.” plus Clear Filters |
| Initial failure | “Unable to load products.” plus Retry |
| Refresh failure with stale data | Stale results remain plus “Unable to refresh products.” and Retry |
| Category failure | Category selector is disabled, but Product results can still render |

There are text loaders, not skeleton-shaped placeholders. Infinite scrolling is not implemented.

### Pagination

- Pagination appears when `pagination.total > 0`.
- It displays `Showing start–end of total products`.
- Previous/Next and numbered buttons call URL navigation while preserving parsed filters.
- The current page receives `aria-current="page"`.
- Controls are disabled while loading and at boundaries.
- The API controls total pages; the client neither appends results nor prefetches adjacent pages.

### Deletion

Delete opens a named confirmation dialog. On success, the modal closes, a status message appears, and `reloadCount` triggers a refetch. Unauthorized responses clear stored/Redux credentials and redirect. Not-found, conflict, validation, and generic failures receive distinct messages where supported.

```mermaid
flowchart TD
    A["Render /products"] --> B{"Auth ready?"}
    B -->|No| C["Checking session"]
    B -->|Yes| D["Parse URL query"]
    D --> E["Fetch categories and products"]
    E --> F{"Product request outcome"}
    F -->|Initial pending| G["Loading text"]
    F -->|Initial error| H["Error + Retry"]
    F -->|Success, no rows| I["Contextual empty state"]
    F -->|Success, rows| J{"Viewport below md?"}
    J -->|Yes| K["Product cards"]
    J -->|No| L["Product table"]
    K --> M["Pagination"]
    L --> M
    M -->|query/page changes| D
```

---

## 6. Product Detail Page

### Storefront detail status

A shopper-facing Product detail page is **not implemented**. There is no `/products/[slug]`, gallery viewer, shopper variant picker, live stock message, specifications presentation, related-products query, add-to-cart action, or availability-gated purchase UI.

### Actual dynamic Product page: edit form

`/products/[id]/edit` is the only dynamic Product route. Its sections are:

| Section | Implemented controls/behavior |
|---|---|
| Basic Information | Product name, slug, short/long descriptions, category, comma-separated tags |
| Images | Existing/new preview grids, editable alt text, Earlier/Later ordering, removal, multi-file selection |
| Pricing | Required non-negative base Product price |
| Variants | Repeatable SKU, name, optional price, active flag, one current/pending image, and repeatable key/value attributes |
| Attributes | Repeatable Product-level attribute name and comma-separated values; these serve as catalog specifications data but are not presented on a storefront page here |
| Product Features | Custom message/text, image upload, and Spotify-link customization flags |
| SEO | Title, canonical URL, description, and comma-separated keywords stored in the Product payload |
| Publishing | Draft/active/inactive/archived status, availability, and featured flags |

The edit request and category request start concurrently under one `AbortController`. Product data is transformed into input-friendly strings and rows: images are sorted by `position`, tags/keywords are joined, optional numeric variant prices are stringified, and variant attribute records become key/value rows.

Changing a variant in this form only edits that variant's controlled data. It does not select a customer-visible variant, update the Product base-price display, calculate stock, or switch a main gallery. A newly selected variant image switches that row's preview to a blob URL; the current remote image is preserved until save.

Related products and stock quantities are absent from both the UI and current `Product` interface.

---

## 7. Product Data Model

All canonical Product types live in `lib/api/products.ts`.

### `Product`

| Field | Type | Purpose / frontend usage | Editable here? |
|---|---|---|---|
| `_id` | `string` | Backend Product identifier used for edit/delete routes and requests. | No |
| `productId` | `string` | Ten-character internal ID generated for create and used to namespace uploads. | Generated only |
| `name` | `string` | Display name, list label, image alt fallback. | Yes |
| `slug` | `string` | Catalog slug stored in data and manual-order snapshots; no frontend route consumes it. | Yes |
| `shortDescription` | `string \| undefined` | Optional summary. | Yes |
| `longDescription` | `string \| undefined` | Optional long text. | Yes |
| `category` | `string` | Category `_id`; used for filter/query, select value, and name lookup. | Yes |
| `images` | `ProductImage[]` | Ordered main images. | Yes |
| `variants` | `ProductVariant[]` | Purchasable option records. | Yes |
| `attributes` | `ProductAttribute[]` | Product-level specification-like values. | Yes |
| `customization` | `ProductCustomization` | Supported customer customization flags. | Yes |
| `pricing` | `number` | Base price; displayed/formatted in INR. | Yes |
| `seo` | `ProductSeo` | Stored SEO content; not rendered into dashboard metadata. | Yes |
| `status` | `ProductStatus` | `draft`, `active`, `inactive`, or `archived`. | Yes |
| `tags` | `string[]` | Catalog tags, entered as comma-separated text. | Yes |
| `ratings` | `ProductRating` | Average/distribution read model. Not displayed in this module. | No |
| `reviewCount` | `number` | Review count read model. Not displayed here. | No |
| `isAvailable` | `boolean` | Administrative availability flag and filter. | Yes |
| `isFeatured` | `boolean` | Featured flag and filter. | Yes |
| `createdAt` | `string` | Timestamp and supported list sort key. | No |
| `updatedAt` | `string` | Last-update timestamp. | No |

### Nested interfaces

```ts
type ProductStatus = "draft" | "active" | "inactive" | "archived";

interface ProductImage {
  url: string;
  altText?: string;
  position: number;
}

interface ProductVariant {
  sku: string;
  name: string;
  attributes: Record<string, string>;
  price?: number;
  imageUrl?: string;
  isActive: boolean;
}

interface ProductAttribute {
  name: string;
  values: string[];
}

interface ProductCustomization {
  text: boolean;
  images: boolean;
  spotifyLink: boolean;
}

interface ProductSeo {
  title?: string;
  description?: string;
  keywords: string[];
  canonicalUrl?: string;
}

interface ProductRating {
  average: number;
  distribution: Record<string, number>;
}
```

| Nested field | Purpose |
|---|---|
| `ProductImage.url` | Remote Firebase download URL or, only in local preview state, a blob URL. |
| `ProductImage.altText` | Optional alternative text; Product name is the rendering fallback. |
| `ProductImage.position` | Explicit main-image ordering; list thumbnail picks the minimum. |
| `ProductVariant.sku` / `name` | Required identifier and label. |
| `ProductVariant.attributes` | Variant dimensions such as `{ Color: 'Red' }`. Blank keys are removed during submit. |
| `ProductVariant.price` | Optional override; manual-order selection falls back to Product `pricing`. |
| `ProductVariant.imageUrl` | Optional variant-specific image. |
| `ProductVariant.isActive` | Disables that option in manual-order variant selection. |
| `ProductAttribute.name` / `values` | A Product-wide attribute and its allowed/descriptive values. |
| `ProductCustomization.*` | Independent feature flags; no dependent frontend rules. |
| `ProductSeo.keywords` | Always an array, even when empty. Other SEO members are optional. |
| `ProductRating.distribution` | String-keyed rating counts; exact keys are not constrained by the frontend. |

### Write/query/response types

| Type | Shape/purpose |
|---|---|
| `ProductWriteFields` | Internal complete create/update field set excluding read-only values. |
| `CreateProductPayload` | `ProductWriteFields & { productId: string }`. |
| `UpdateProductPayload` | Alias of `ProductWriteFields`; does not send `productId`. |
| `ProductQueryParams` | Optional pagination, search, filters, and sorting contract. |
| `ProductsResponse` | `{ products, pagination: { page, limit, total, totalPages } }`. |
| `ProductStats` | `{ totalProducts, activeProducts }`. |
| `UploadedImage` | `{ url, path }`; upload response. The form uses `url` and discards returned `path`. |
| `ProductSuccessResponse<T>` | `{ success: true, timestamp, data: T }`. |
| `ProductErrorResponse` | `{ success: false, timestamp, error: { code, message } }`. |

### Component-local form models

`ProductForm` uses string-backed numeric fields so incomplete inputs remain representable:

```ts
type VariantAttributeForm = { key: string; value: string };
type VariantForm = {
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
```

### Example canonical object

```json
{
  "_id": "66c9f6de1a2b3c4d5e6f7890",
  "productId": "aB3dE5gH7J",
  "name": "Hand-painted Keepsake Box",
  "slug": "hand-painted-keepsake-box",
  "shortDescription": "A hand-painted wooden keepsake box.",
  "longDescription": "Made and painted by hand.",
  "category": "66c9f6101a2b3c4d5e6f7000",
  "images": [
    {
      "url": "https://firebasestorage.googleapis.com/v0/b/example/o/product_images%2FaB3dE5gH7J%2Fmain.webp?alt=media",
      "altText": "Hand-painted keepsake box",
      "position": 0
    }
  ],
  "variants": [
    {
      "sku": "BOX-RED",
      "name": "Red",
      "attributes": { "Color": "Red" },
      "price": 899,
      "imageUrl": "https://firebasestorage.googleapis.com/v0/b/example/o/product_images%2FaB3dE5gH7J%2Fred.webp?alt=media",
      "isActive": true
    }
  ],
  "attributes": [{ "name": "Material", "values": ["Wood"] }],
  "customization": { "text": true, "images": false, "spotifyLink": false },
  "pricing": 799,
  "seo": {
    "title": "Hand-painted Keepsake Box",
    "description": "Personalized handcrafted keepsake box.",
    "keywords": ["keepsake", "handmade"],
    "canonicalUrl": "https://example.com/products/hand-painted-keepsake-box"
  },
  "status": "active",
  "tags": ["gift", "handmade"],
  "ratings": { "average": 4.8, "distribution": { "5": 18, "4": 3 } },
  "reviewCount": 21,
  "isAvailable": true,
  "isFeatured": true,
  "createdAt": "2026-09-01T10:00:00.000Z",
  "updatedAt": "2026-09-12T08:30:00.000Z"
}
```

Types provide compile-time expectations only. `apiRequest<T>` casts parsed JSON without runtime schema validation.

---

## 8. Data Flow

### Listing flow

The URL is durable list-query state; React state holds a draft copy until submit. A serialized-query `key` remounts `ProductsListContent`, reinitializing its draft and all request state after navigation. Categories are consequently fetched again on every query remount.

### Create/edit flow

1. Edit mode fetches Product and Category data after a token is available; create mode fetches categories only.
2. Inputs update local state.
3. Submit performs client validation.
4. Create mode generates a ten-character `productId`; edit mode reuses the fetched `productId` for uploads.
5. Main and variant files upload through REST before the Product write.
6. Removed main images are deleted from storage before edit PATCH.
7. Local form state is normalized into `UpdateProductPayload`.
8. POST or PATCH writes the Product.
9. Replaced old variant images are deleted after a successful PATCH.
10. Preview URLs are revoked on success and the router replaces the route with `/products`.

These operations are not transactional. A later failure can leave an uploaded orphan, a Product referring to a deleted main image, or a saved Product followed by a failed old-variant-image cleanup.

```mermaid
sequenceDiagram
    actor Admin
    participant Route as App Router page
    participant Auth as Auth/Redux clients
    participant UI as ProductsList or ProductForm
    participant Service as Product API service
    participant Fetch as apiRequest
    participant API as REST API

    Admin->>Route: Open Product route
    Route->>Auth: Render protected client boundary
    Auth->>Auth: Restore and verify local token
    Auth->>UI: Render with bearer token
    UI->>Service: Typed function call
    Service->>Fetch: Path, method, payload/token/signal
    Fetch->>API: HTTP request
    API-->>Fetch: JSON success/error envelope
    alt 2xx
        Fetch-->>Service: Parsed response
        Service-->>UI: Unwrapped data
        UI-->>Admin: Updated list/form UI
    else non-2xx
        Fetch-->>Service: throw ApiError
        Service-->>UI: canonical error inspection
        UI-->>Admin: Inline error, retry, or login redirect
    end
```

---

## 9. API Service Layer

### Shared request behavior

`apiRequest<T>`:

- resolves paths against normalized `NEXT_PUBLIC_API_URL`;
- defaults to `GET` and sends `Accept: application/json`;
- adds `Authorization: Bearer <token>` when supplied;
- JSON-stringifies non-`FormData` bodies and sets `Content-Type: application/json`;
- lets the browser set multipart boundaries for `FormData`;
- accepts an optional `AbortSignal`;
- parses response text as JSON where possible and returns `null` for an empty body; and
- throws `ApiError(status, data)` for every non-2xx response.

It does not implement timeout, retry, refresh-token logic, response-schema validation, request caching, or deduplication.

### Product functions

| Function | Request | Parameters | Resolves to | Called by / error handling |
|---|---|---|---|---|
| `getProducts` | `GET /products?<query>` | `params`, `token`, optional `signal` | `ProductsResponse` | List and manual-order search. Aborts ignored; list handles unauthorized specially and exposes retry. |
| `getProduct` | `GET /products/{encoded id}` | `id`, `token`, optional `signal` | `Product` | Edit form. Not-found has a dedicated load state; unauthorized logs out. |
| `getProductStats` | `GET /products/stats` | `token`, optional `signal` | `ProductStats` | Dashboard stats. Unauthorized logs out; other failures show one error card. |
| `createProduct` | `POST /products` JSON | `CreateProductPayload`, `token` | `Product` | Create form after uploads. Canonical validation/conflict/not-found/unauthorized messages are mapped. |
| `updateProduct` | `PATCH /products/{encoded id}` JSON | `id`, `UpdateProductPayload`, `token` | `Product` | Edit form after upload/main-image removal. Same error mapping. |
| `uploadProductImages` | `POST /products/images` multipart | `productId`, `File[]`, `token` | `{ images: UploadedImage[] }` | Main and variant image upload. Appends one `productId` and repeated `images` fields. |
| `deleteProductImage` | `DELETE /products/images` JSON | Firebase storage `path`, `token` | `{ message, path }` | Removed main images before PATCH and replaced variant images after PATCH. |
| `deleteProduct` | `DELETE /products/{encoded id}` | `id`, `token` | Deleted `Product` | List confirmation dialog. Success refetches; canonical failures are mapped. |
| `getProductError` | No request | `unknown` | Recognized `{ code, message }` or `null` | All Product clients. Requires `ApiError` plus the exact canonical error shape and a known code. |

Recognized Product codes are `VALIDATION_ERROR`, `UNAUTHORIZED`, `PRODUCT_NOT_FOUND`, `PRODUCT_CONFLICT`, and `INTERNAL_SERVER_ERROR`.

### Request/response examples

```http
GET /products?page=1&limit=20&search=box&status=active&sortBy=pricing&sortOrder=asc
Authorization: Bearer <admin-token>
```

```json
{
  "success": true,
  "timestamp": "2026-09-15T10:00:00.000Z",
  "data": {
    "products": [],
    "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
  }
}
```

No backend controller, persistence, or Firebase implementation detail is assumed here; only the frontend's observed request contract is documented.

---

## 10. Search System

There are two distinct implemented Product searches.

### Product list search

| Concern | Implementation |
|---|---|
| Input | Controlled `draft.search`, labelled “Search products”, maximum 200 characters |
| Trigger | Form submission via Search or Apply Filters |
| Debouncing | None; typing performs no request |
| URL sync | Trimmed non-empty value becomes `search`; apply resets page to 1 |
| API | `getProducts` forwards `search` with all combined query values |
| Loading | Submit buttons disable; initial loader or stale-results opacity appears |
| Empty | Filtered empty state offers Clear Filters |
| Errors | Initial/refresh error panels with Retry |

```mermaid
flowchart LR
    Type["Type search draft"] --> Submit["Submit form"]
    Submit --> Trim{"Trimmed value empty?"}
    Trim -->|Yes| Omit["Omit search parameter"]
    Trim -->|No| URL["Set URL search parameter"]
    Omit --> Push["router.push; page = 1"]
    URL --> Push
    Push --> Remount["URL-keyed list remount"]
    Remount --> API["getProducts"]
    API --> Result{"Results?"}
    Result -->|Rows| Render["Cards/table"]
    Result -->|None| Empty["Filtered empty state"]
    Result -->|Failure| Error["Error + Retry"]
```

### Manual-order Product search

`ManualOrderItem` performs a separate, real debounced search:

- state changes immediately clear old results and mark loading;
- an effect waits **300 ms**;
- it requests page 1, limit 12, with trimmed search or no search value;
- cleanup clears the timer and aborts the old request;
- loading, error/Retry, result list, and no-results states are shown in a scrollable panel; and
- selecting a Product copies its base `pricing` into the order line.

This search does not synchronize to the URL because it is transient state inside a modal workflow.

---

## 11. Filter System

### Implemented controls

| Control | URL/API key and accepted value | Behavior |
|---|---|---|
| Category | `category=<Category._id>` | Options load from `/categories`; selector disables on loading/failure. |
| Status | `status=draft\|active\|inactive\|archived` | Unknown URL values are ignored. |
| Availability | `isAvailable=true\|false` | Any other URL value is ignored. |
| Featured | `isFeatured=true\|false` | Any other URL value is ignored. |
| Minimum price | `minPrice=<non-negative number>` | Number input has `min=0`; invalid URL values are ignored. |
| Maximum price | `maxPrice=<non-negative number>` | Same handling; form rejects minimum greater than maximum. |
| Sort field | `sortBy=createdAt\|pricing\|name` | Invalid values default to `createdAt`. |
| Sort order | `sortOrder=asc\|desc` | Only exact `asc` selects ascending; otherwise descending. |

### URL and state synchronization

- `parseUrlQuery` sanitizes URL values into `ProductQueryParams`.
- `formFromQuery` creates string values suitable for controlled fields.
- Draft edits do not change the URL or request data until submit.
- Apply spreads `DEFAULT_QUERY`, so page becomes 1 and limit becomes 20 while all selected controls combine in one request.
- Clear navigates to the explicit defaults: `/products?page=1&limit=20&sortBy=createdAt&sortOrder=desc`.
- Pagination spreads the current parsed query and changes only `page`.
- A URL `limit` must be a positive integer and is capped at 100; `page` falls back to 1.
- `hasFilters` excludes default pagination values but includes search/filter fields and non-default sort.

### Examples

```text
/products?page=1&limit=20&category=66c9f6101a2b3c4d5e6f7000&status=active&isAvailable=true&sortBy=name&sortOrder=asc
```

```text
/products?page=3&limit=20&search=keepsake&isFeatured=true&minPrice=500&maxPrice=1500&sortBy=pricing&sortOrder=asc
```

The browser's numeric input constraints supplement the custom cross-field check. URL price parsing checks non-negativity but not `Number.isFinite`, so a hand-authored `Infinity` value can pass the parser; finite validation would be an appropriate hardening improvement.

---

## 12. Variant Selection

### Product administration form

The Product form implements **variant authoring**, not storefront variant selection.

- A Product defaults to no variants.
- Add Variant appends an active row with blank SKU/name, no price/image, and no attributes.
- SKU and name are required for every row.
- Optional price must be finite and non-negative.
- Attributes are edited as key/value rows and converted with `Object.fromEntries`; rows with blank keys are dropped.
- A variant image can be selected/replaced and previewed. Pending preview removal restores the still-preserved current URL in edit mode.
- Removing a variant revokes its pending preview URL but does not explicitly delete its existing remote variant image.
- The active checkbox controls `isActive`.

There is no stock quantity in the Product/variant types, no default-variant flag, and no form rule selecting one variant as primary.

### Actual selectable variant UI: manual orders

After an administrator chooses a Product in `ManualOrderItem`:

- if the Product has variants, the default `variantSku` is blank and the select is required;
- all variants are listed, but inactive ones are disabled;
- choosing a variant updates `variantSku` and sets `unitPrice` to `variant.price ?? product.pricing`;
- the selected Product preview changes to `variant.imageUrl ?? product.images[0]?.url`; and
- quantity/subtotal calculation continues from the editable order-line unit price.

```mermaid
flowchart TD
    Product["Select Product"] --> Has{"Has variants?"}
    Has -->|No| Base["Use Product base price and first image"]
    Has -->|Yes| Empty["Required variant select starts empty"]
    Empty --> Options["Inactive options disabled"]
    Options --> Choose["Choose active SKU"]
    Choose --> Price["unitPrice = variant.price ?? product.pricing"]
    Choose --> Image["preview = variant.imageUrl ?? first Product image"]
```

No customer UI changes price/image/stock because no customer Product detail exists.

---

## 13. Image Handling

### Rendering

| Context | Source selection | Dimensions/layout | Fallback |
|---|---|---|---|
| Product list | Main image with the lowest `position` | `48 × 48`, `object-cover` | “No image” tile |
| Existing form images | Stored `image.url` sorted by `position` on load | Explicit `160 × 120`; responsive 2/4/6-column grid | None on load failure |
| New main image preview | `URL.createObjectURL(file)` | Same tile grid | None |
| Variant row | Pending blob URL, else current `imageUrl` | `160 × 120`, fixed visual width | Image omitted if neither exists |
| Manual order | Selected variant image, else `product.images[0]?.url` | `56 × 56` | “No image” tile |

Every use of Next.js `Image` sets `unoptimized`, bypassing Next's image transformation pipeline. The empty `next.config.ts` also has no Firebase remote-host allowlist. Width and height still reserve intrinsic layout space. No `priority` is set, so Next Image's default lazy-loading behavior applies to off-screen images, but optimization and placeholders are disabled.

Alt text uses stored `altText` or Product name in the Product module. New main previews temporarily use the file name. Variant previews use the file name, variant name, or “Variant N”. No `onError` fallback is implemented for broken URLs.

### Selection and validation

- Accepted main/variant image types: JPEG/JPG, PNG, GIF, WEBP.
- Both MIME type and filename extension must be accepted.
- Maximum size is 10 MiB per file.
- Main images are capped at 20 across retained existing images, already-pending images, and the current selection.
- Each variant permits one image; the main-image total does not count variant images.
- Main-image alt text is editable before submit.
- Existing and pending main images can each be reordered internally with Earlier/Later; pending images always follow existing images in the final array, so the two groups cannot be interleaved.
- Final positions are rewritten contiguously from zero.

The visible section copy says “Up to 20 new images”, while validation actually caps the retained-existing-plus-new total at 20. The copy should be corrected.

### REST/Firebase URL lifecycle

1. Create generates a 10-character `productId`; edit reuses the fetched one.
2. `uploadProductImages` posts `productId` and files as multipart data.
3. The frontend stores returned URLs; it does not directly contact Firebase to upload.
4. Main-image removals use `getFirebaseImagePath(url)` and are deleted before edit PATCH.
5. Replaced variant-image URLs are converted to unique paths and deleted after successful PATCH.

`getFirebaseImagePath` only accepts decoded paths matching:

```regex
^product_images\/[A-Za-z0-9]{10}\/(?!.*\.\.).+[^/]$
```

This guards the delete endpoint from arbitrary paths but couples cleanup to the current Firebase download-URL shape and directory convention. The upload response already supplies `path`, but the form discards it.

Pending variant blob URLs are revoked on replacement/removal, unmount, and success. Main-image blob URLs are revoked on individual removal and success, but not by an unmount cleanup; navigating away with pending main images can retain them until the document is unloaded.

---

## 14. Cart Integration

There is **no cart implementation** in this repository:

- no cart component, hook, context, Redux slice, API service, key, or Product “Add to cart” action exists;
- quantities are present only in the separate manual-order form; and
- variants are not preserved in a shopper cart because no shopper cart exists.

The only `localStorage` keys are authentication keys from `lib/auth/storage.ts`:

```json
{
  "admin_access_token": "<bearer token>",
  "admin_email": "administrator@example.com"
}
```

`AuthSessionProvider` reads the token after refresh, verifies it through the auth API, restores Redux credentials on success, clears the two keys on 401, and preserves them during a transient verification failure. This must not be described as cart persistence.

If this workspace is expected to contain the customer storefront, that code is not present in the inspected root and should be documented in its actual repository rather than inferred here.

---

## 15. State Management

| State category | Mechanism | Examples | Persistence/lifetime |
|---|---|---|---|
| Authentication | Redux Toolkit `auth` slice | token, email, authenticated flag | Restored from auth `localStorage`; cleared on logout/401 |
| Product entities/results | Local React state | `data`, `stats`, selected manual-order `Product` | Component lifetime only; no normalized store/cache |
| List query | URL search parameters | page, search, filters, sort | Shareable/bookmarkable/browser history |
| Filter draft | Local React state | string-backed `FilterForm` | Discarded/remounted after URL navigation |
| Create/edit draft | Local React state | scalar fields, arrays, flags, errors/stages | Lost on navigation/refresh; no autosave |
| File previews | Local state plus `useRef` registry | blob URLs and `File` objects | Browser memory until revoked/unmount/document end |
| Retry/refetch triggers | Local counters | `reloadCount`, manual-order `retry` | Component lifetime |

The code contains no Product Redux slice, Context, RTK Query, React Query, SWR, server-action state, optimistic cache, or persisted Product state. URL state suits a shareable administrative query, while transient form/UI state stays local. This rationale is inferred from behavior; it is not recorded in source comments.

---

## 16. Custom Hooks

### Product-specific hooks

None are implemented. Product fetching and mutations are invoked directly inside components with native React hooks.

### Shared hooks used by Product code

| Hook | Parameters | Returns | Internal behavior | Product usage |
|---|---|---|---|---|
| `useAppSelector` | Typed selector callback | Selected `RootState` value | `useSelector.withTypes<RootState>()` | Reads `auth.accessToken` and shell email. |
| `useAppDispatch` | None | Typed Redux dispatch | `useDispatch.withTypes<AppDispatch>()` | Clears credentials after unauthorized responses/logout. |
| `useAuthInitialization` | None | `initializing \| ready \| error` | Reads `AuthInitializationContext`; throws if provider missing. | `AuthBoundary` waits until session initialization is ready. |

```tsx
const token = useAppSelector((state) => state.auth.accessToken);
const dispatch = useAppDispatch();

if (getProductError(error)?.code === "UNAUTHORIZED") {
  clearStoredAuth();
  dispatch(clearCredentials());
  router.replace("/login");
}
```

Native hooks used are `useState`, `useEffect`, `useCallback`, and `useRef`, plus Next's `useRouter`, `useSearchParams`, and `usePathname`. A future `useProducts`/`useProductForm` extraction would be new architecture, not current behavior.

---

## 17. Utility Functions

### Exported Product utilities

| Function | Input/output | Logic | Example |
|---|---|---|---|
| `generateProductId()` | none → `string` | Fills ten `Uint32` values with `crypto.getRandomValues`, maps each modulo 62 to `[A-Za-z0-9]`, and joins. | `aB3dE5gH7J` |
| `getFirebaseImagePath(url)` | URL string → path or `null` | Parses `/o/<encoded path>`, decodes it, and validates the exact `product_images/{10-char-id}/{file}` convention with traversal protection. | Firebase URL → `product_images/aB3dE5gH7J/main.webp` |

Modulo mapping introduces a very small character-distribution bias because 2³² is not divisible by 62; the implementation still uses cryptographically strong random source values.

### `ProductsList.tsx` local utilities

| Function | Responsibility | Example |
|---|---|---|
| `positiveInteger(value, fallback)` | Accepts positive integer URL values or returns a fallback. | `positiveInteger('3', 1) === 3`; `'0'` → `1` |
| `parseUrlQuery(searchParams)` | Sanitizes the complete listing URL into `ProductQueryParams`; caps limit at 100. | Unknown status is omitted. |
| `formFromQuery(query)` | Converts booleans/numbers/undefined into controlled string fields. | `isAvailable: false` → `'false'` |
| `queryString(query)` | Includes non-`undefined`, non-empty values in `URLSearchParams`. | `{ page: 2, isFeatured: false }` → `page=2&isFeatured=false` |
| `formatPrice(value)` | Formats INR for the Product list, retaining up to two fraction digits. | `499` → `₹499.00` or locale-equivalent output |

### `ProductForm.tsx` local utilities

| Function | Responsibility |
|---|---|
| `optionalNumber(value)` | Returns `undefined` for whitespace-only input; otherwise `Number(value)`. |
| `validateImageFiles(files)` | Enforces allowed MIME + extension and 10 MiB maximum size. |
| `getSubmitError(error)` | Maps recognized Product error codes to form messages. |
| `moveImage(items, index, direction)` | Immutably swaps an item one position earlier/later and no-ops at a boundary. |
| `validate()` | Checks required Product/category/price, variant, and attribute invariants before network work. |

### Cross-module Product formatting

`ManualOrderItem` exports `formatMoney`, another `Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })` helper, and `lib/utils/manual-order.ts` provides precise paise conversion and Product-to-order-line transformation. The list and order flows currently duplicate currency-formatting logic with slightly different fraction-digit options.

There is no slug helper: submit simply performs `slug.trim().toLowerCase()`. Spaces and other characters are not converted to hyphens client-side.

---

## 18. Loading Experience

| Phase | Implemented experience |
|---|---|
| Auth bootstrap | Full-screen “Checking session...” page |
| Auth verification failure | Full-screen explanation and Try again |
| Listing Suspense | Bordered text fallback |
| First list fetch | Bordered “Loading products...” text |
| List refresh/query | Existing cards/table retained at reduced opacity; buttons disabled |
| Category list | Filter option says “Loading categories...” and select is disabled |
| Edit Product fetch | `Card` with “Loading product...” |
| Product stats | Cards show `...` until data arrives |
| Form submit | Submit label changes through “Uploading images...”, “Removing deleted images...”, “Creating/Updating product...”, and “Removing replaced images...” where applicable |
| Manual-order search | “Searching products...” inside an `aria-busy` results panel |
| Remote images | Default Next lazy loading when not in the initial viewport; no placeholder/blur state |

The module has no skeleton components, progress percentage, spinner, streaming Product data, route `loading.tsx`, or explicit progressive image placeholder. Suspense exists primarily around the component using `useSearchParams`; the actual Product fetch is an effect after hydration.

---

## 19. Error Handling

| Failure | User experience |
|---|---|
| Session verification network/server failure | Saved session remains; full-screen error with Try again |
| Session verification or Product request unauthorized | Stored/Redux auth clears and navigation replaces with `/login` |
| Initial list failure | Inline load error and Retry |
| List refresh failure | Stale data remains; refresh error and Retry |
| Category list failure | Category filter disabled; Product list still works |
| Category form failure/no categories | Selector disabled/empty and custom validation blocks save |
| Edit Product not found | “Product not found.” and Back to products |
| Other edit load failure | “Unable to load product.” and Back to products |
| Form validation | Form-level `role="alert"` with the first detected issue |
| API validation | Canonical server message displayed |
| Conflict | “Product slug or variant SKU already exists.” |
| Generic save/network error | “Unable to save the product. Please try again.” |
| Image validation | Inline type/size/count message; variant-specific messages use `role="alert"` |
| Invalid removable Firebase URL | Save stops with a local explanatory error |
| Upload count mismatch for variants | Save stops with “Some variant images could not be uploaded.” |
| Delete not found/conflict/validation | Specific status text; dialog remains for failures |
| Broken image URL | Browser broken-image behavior; no `onError` fallback |
| Invalid route ID | API request then not-found or generic inline load state; no Next 404 boundary |

GET cleanup deliberately ignores aborts. `getProductError` avoids trusting arbitrary `ApiError.data`, but successful payloads have no runtime validation. There are no automatic retries, error telemetry, error boundary files, or rollback/compensation for multi-request image/save operations.

---

## 20. SEO Implementation

### Implemented

- Global dashboard metadata only: title “Harsh Hasthkala Dashboard” and description “Internal administration panel”.
- Geist font and `<html lang="en">` are configured in the root layout.
- The Product form edits `seo.title`, `seo.description`, `seo.keywords`, and `seo.canonicalUrl` as backend data.
- SEO title has a 70-character HTML maximum; SEO description has a 170-character maximum.
- Blank optional SEO strings are omitted; keywords are trimmed from comma-separated text.
- The Product slug is trimmed and lowercased before save.

### Not implemented

- route-level or dynamic Product metadata;
- a slug-addressed Product page;
- canonical `<link>` generation;
- Open Graph/Twitter cards;
- JSON-LD Product/Breadcrumb structured data;
- Product sitemap/robots integration; or
- client validation of canonical URL format or a slug pattern.

The example canonical URL stored in [Section 7](#7-product-data-model) would not affect this dashboard's document head. Implementing storefront SEO requires a real customer route and `generateMetadata`; merely editing these fields is not SEO rendering.

---

## 21. Responsive Design

Tailwind v4 is loaded through `@import "tailwindcss"`; the UI uses default `sm`, `md`, `lg`, and `xl` breakpoints.

| Area | Mobile | Tablet | Desktop |
|---|---|---|---|
| Dashboard navigation | Off-canvas 256 px sidebar with backdrop and menu button | Same until `lg` | Fixed sidebar; content receives `lg:pl-64` |
| Page padding | `p-4` | `sm:p-6` | `lg:p-8` |
| Listing heading/actions | Vertical | Horizontal from `sm` | Horizontal |
| Search row | Vertical | Horizontal from `sm` | Horizontal |
| Filter grid | One column | Two from `sm` | Four from `xl` |
| Results | Product cards below `md` | Scrollable wide table from `md` | Same table |
| Pagination | Vertical summary/controls | Horizontal from `sm` | Horizontal |
| Main image editor | Two columns | Four from `sm` | Six from `lg` |
| Basic/SEO form grids | One column | Two from `sm` | Two |
| Variant fields | One column | Two from `sm` | Three from `lg` |
| Publishing/features | One column | Three from `sm` | Three |
| Form actions | Sticky bottom row at every size | Same | Same |

```text
Mobile (< md)                   Desktop (>= lg)
┌──────────────────┐           ┌────────┬──────────────────────────┐
│ Header / menu    │           │ Fixed  │ Header                   │
├──────────────────┤           │ side-  ├──────────────────────────┤
│ Filters (stack)  │           │ bar    │ Filters (up to 4 cols)   │
├──────────────────┤           │        ├──────────────────────────┤
│ Product card     │           │        │ Scrollable Product table │
│ Product card     │           │        ├──────────────────────────┤
├──────────────────┤           │        │ Pagination               │
│ Pagination       │           └────────┴──────────────────────────┘
└──────────────────┘
```

Images use fixed rendered heights with `object-cover`, so source aspect ratios are cropped rather than distorting. The desktop table deliberately allows horizontal scroll at narrower `md` widths.

---

## 22. Accessibility

### Implemented strengths

| Area | Evidence |
|---|---|
| Labels | Shared `Input` renders `<label htmlFor>`; selects/textareas use `FieldLabel` or wrapping labels; search has `aria-label`. |
| Input description | `Input` connects helper/error text with `aria-describedby` and exposes `aria-invalid`. |
| Images | Stored alt text falls back to Product/variant/file name; no-image states are textual. |
| Keyboard basics | Actions are native links/buttons/inputs/selects; focus-visible styles are present on shared buttons/navigation and many result actions. |
| Pagination | Current page uses `aria-current="page"`; unavailable controls are disabled. |
| Delete dialog | Uses `role="dialog"`, `aria-modal="true"`, and `aria-labelledby`. |
| Feedback | Form validation uses `role="alert"`; delete feedback uses `role="status"`; manual search uses `aria-busy` and status/alert roles. |
| Navigation | Main navigation has an accessible label and active-page state; mobile open/close controls have labels. |
| Decorative icons | Header/sidebar SVGs use `aria-hidden="true"`. |

### Audit findings and improvements

These are observed gaps, not implemented claims:

1. The delete dialog does not move focus into itself, trap focus, restore trigger focus, or close on Escape.
2. Repeated Earlier/Later/Remove image controls do not include the affected image in their accessible names.
3. The main image file input has no explicit associated `<label>`.
4. List and edit loading text generally lacks `role="status"`/`aria-live`, and the results container lacks `aria-busy` during refresh.
5. Form-level errors are not linked to specific invalid fields and focus is not moved to the error or first invalid field.
6. Broken remote images have no accessible fallback transition.
7. Table headers do not declare `scope="col"` explicitly, although semantic `<th>` elements are used.
8. Color contrast has not been programmatically verified; status meaning is also conveyed by text, which avoids color-only communication.
9. Image reordering is button-based and keyboard-operable, but there is no announcement of the new position.
10. There is no skip link in the shared dashboard shell.

---

## 23. Performance Optimizations

### Implemented optimizations

| Optimization | Actual effect |
|---|---|
| Server route wrappers | Keeps route composition server-side until interactivity/auth boundaries are reached. |
| Suspense around `useSearchParams` consumer | Supplies a stable listing fallback and satisfies client search-parameter rendering requirements. |
| Abort controllers | Cancel stale/unmounted Product, category, stats, and manual-search GET requests. |
| Manual-order debounce | Avoids a Product request on every keystroke; 300 ms delay. |
| Pagination | Bounds list responses to 20 by default and at most 100 from URL input. |
| Stale-result retention | Avoids blanking the result surface during query refresh. |
| `useCallback(loadProducts)` | Stabilizes the load function for effect dependencies within a mounted query. |
| Blob URL cleanup | Variant previews are tracked and revoked; removed/successfully submitted main previews are revoked. |
| Explicit image dimensions | Reduces layout shift even though optimization is disabled. |

### Not implemented / future recommendations

| Recommendation | Reason tied to current code |
|---|---|
| Enable Next image optimization with Firebase `remotePatterns` | Every Product image currently sets `unoptimized`, so resizing/format negotiation is bypassed. |
| Cache/dedupe Product and Category queries | URL-keyed remounts refetch categories and products; no client data cache exists. |
| Avoid remounting all list state for query changes | A stable content component could retain category data while synchronizing only the query/draft intentionally. |
| Add runtime response validation | Generic TypeScript casts cannot protect rendering from malformed responses. |
| Clean main preview URLs on unmount | Current unmount cleanup only tracks variant previews. |
| Make image/save operations transactional or compensating | Current multi-request order can orphan uploads or desynchronize saved URLs and storage. |
| Store upload `path` with image state | Re-parsing URLs for deletion is brittle and discards data already returned by upload. |
| Split/memoize form subtrees only after profiling | `ProductForm` is large and every controlled change rerenders it; no `memo`/`useMemo` is currently used. |
| Add request timeout/observability | Fetch can wait indefinitely and errors are not reported outside inline UI. |

There is no infinite scrolling, virtualization, optimistic mutation, Product prefetch strategy, explicit lazy component import, service worker, or Product API request cache.

---

## 24. Developer Guide

### Add a new Product field

1. Update the canonical `Product` and, if writable, `ProductWriteFields` contract in `lib/api/products.ts`.
2. Add initialized local state in `components/products/ProductForm.tsx`.
3. In edit mode, map the fetched value into that state.
4. Add a labelled control in the appropriate `Section`.
5. Extend `validate()` if the field has cross-field/business rules; also add native constraints where useful.
6. Normalize the field into `payload` in `handleSubmit`, preserving the current convention of omitting blank optionals.
7. If it belongs in the list, add it to both the mobile card and desktop table in `ProductResults`.
8. If it is filterable/sortable, follow the next procedure and coordinate the REST contract.
9. Add focused tests: the current repository has no Product-specific tests, so this is an important gap to close.

Read-only backend fields should not be added to `ProductWriteFields`. If API shapes may vary, add runtime parsing rather than only widening TypeScript types.

### Create a Product component

- Place Product-owned UI in `components/products/`.
- Define explicit props using types imported from `lib/api/products.ts` rather than duplicating the domain shape.
- Keep browser-only behavior behind `"use client"`; omit the directive for pure Server Components.
- Reuse `Button`, `Card`, and `Input` for consistent focus, labels, and colors.
- Move file-private logic out of `ProductsList.tsx` or `ProductForm.tsx` only when the new component has a stable responsibility.
- Render it from the relevant App Router page or parent component and preserve auth handling through the existing route composition.

### Add a new filter

Modify `components/products/ProductsList.tsx` in all of these places:

1. `FilterForm` and its initial mapping in `formFromQuery`;
2. `parseUrlQuery` with an explicit allowlist/conversion;
3. the filter control JSX;
4. `applyFilters` payload construction;
5. `hasFilters` so empty-state/reset behavior remains correct; and
6. `ProductQueryParams` in `lib/api/products.ts` so `getProducts` exposes the value.

`queryString` is generic and normally needs no change. Apply should continue resetting page to 1; pagination should continue preserving the parsed query.

### Update ProductCard-like output

There is no `ProductCard` file. Mobile cards and the desktop row are both inline in `ProductResults` in `components/products/ProductsList.tsx`. Update both branches to avoid divergent Product information. If the presentation grows, extract `ProductMobileCard` and `ProductTableRow` with shared thumbnail/formatters.

### Integrate a new Product API

1. Add request/response types and a named function to `lib/api/products.ts`.
2. Use `apiRequest` so URL construction, JSON/FormData behavior, token attachment, abort support, and `ApiError` stay consistent.
3. If the endpoint returns the canonical Product envelope, use `productData`; it is currently file-private.
4. Pass the Redux token from the calling Client Component and an `AbortSignal` for abortable reads.
5. Handle `UNAUTHORIZED` consistently by clearing `lib/auth/storage.ts`, dispatching `clearCredentials`, and replacing the route with `/login`.
6. Provide initial, stale-refresh, empty, and retry UI as relevant.
7. Do not document or depend on backend internals beyond the observed REST contract.

### Add a customer Product detail/cart later

This would be a new storefront feature, not an extension of an existing detail page. It requires an explicit route decision, public API/auth policy, server/client fetching strategy, metadata/JSON-LD plan, variant availability model, and a real cart state/persistence schema. Do not reuse the admin auth keys as cart storage.

### Verification commands

```powershell
npm run lint
npm test
npm run build
```

At documentation time, `npm run lint` passes. Product-specific component/API tests are absent, so lint/build alone do not verify the behavioral flows described above.

---

## 25. Complete User Journey

### Implemented administrative journey

1. **Open the app:** the root provider reads `admin_access_token`, verifies the session, and fills Redux; failures show retry or redirect to login.
2. **Visit Products:** the sidebar opens `/products`; the URL query initializes listing controls.
3. **Browse:** categories and a default page of 20 newest Products load; mobile shows cards and `md+` shows a table.
4. **Search/filter/sort:** the administrator edits draft controls and submits; normalized values move to the URL and the list refetches from page 1.
5. **Paginate:** URL navigation preserves current query values and loads the selected page.
6. **Create:** Add Product opens the empty form; the administrator fills fields, optionally adds/reorders images and variants, and submits. Files upload, POST creates the Product, and the route returns to `/products`.
7. **Edit:** Edit opens the `_id` route, hydrates every editable field, then uploads/deletes images and PATCHes on save.
8. **Delete:** Delete requires confirmation; success displays a message and refetches.
9. **Use in a manual order:** the order modal debounces Product search, lets the admin choose an active variant, updates its image/price, and snapshots Product data into an order line.
10. **Refresh:** auth persists and is reverified. Product drafts and results do not persist; `/products` query state survives when it remains in the URL.

### Requested shopper journey status

`Visit listing → browse → search/filter → open Product slug → select variant → add to cart → cart survives refresh` is **not an implemented end-to-end path in this repository**. Only the administrative browse/search/filter and manual-order variant steps exist. There is no shopper detail or cart persistence stage.

```mermaid
sequenceDiagram
    actor Admin
    participant Auth as AuthSessionProvider
    participant List as /products + ProductsList
    participant API as Product REST service
    participant Form as ProductForm
    participant Order as ManualOrderItem

    Admin->>Auth: Open dashboard
    Auth->>API: Verify stored bearer token
    API-->>Auth: Authenticated admin
    Admin->>List: Open Products
    List->>API: GET categories + filtered Product page
    API-->>List: Products and pagination
    Admin->>List: Submit search/filters or page
    List->>List: Push normalized URL query
    List->>API: GET next Product query
    alt Create
        Admin->>Form: Open /products/new
        Form->>API: Upload selected images
        Form->>API: POST Product
        Form-->>List: replace /products
    else Edit
        Admin->>Form: Open /products/{_id}/edit
        Form->>API: GET Product
        Form->>API: Upload/delete images as needed
        Form->>API: PATCH Product
        Form-->>List: replace /products
    else Delete
        Admin->>List: Confirm delete
        List->>API: DELETE Product
        API-->>List: Success
        List->>API: Refetch current query
    end
    Admin->>Order: Add offline-order item
    Order->>API: Debounced Product search
    API-->>Order: Up to 12 Products
    Admin->>Order: Select Product and active variant
    Order->>Order: Update image, unit price, subtotal
```

---

## Maintenance Summary

The current module is an admin CRUD client built around client-side REST fetching, URL-backed listing state, local form state, Redux-backed authentication, and backend-mediated Firebase image operations. Its strongest maintenance constraints are the absence of runtime response validation/caching/tests, the non-transactional image mutation sequence, and the fact that Product SEO/cart/storefront behaviors described in broader product requirements are not present in this codebase.
