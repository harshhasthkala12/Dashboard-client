# Dashboard Client – Product Module Documentation

> Official client-side reference, updated on 2026-08-23 against the canonical Dashboard Server Product contract.

## 1. Overview

The Product module lets an authenticated administrator list, search, filter, sort, paginate, create, edit, and delete store products. It also manages product images, variants, descriptive attributes, customization flags, SEO metadata, publishing state, availability, and featured state. The dashboard home page consumes a product statistics endpoint for total and active counts.

The module is mounted in the shared authenticated admin shell. The sidebar links to `/products`; `AuthBoundary` withholds all product UI until the saved bearer token has been verified and redirects unauthenticated users to `/login`. Product endpoints return a standard `{ success, timestamp, data }` envelope, which the Product API service unwraps before returning domain data to components.

### Backend APIs used

All calls use `NEXT_PUBLIC_API_URL` as the backend base URL and send `Authorization: Bearer <accessToken>`. The module calls:

| Method | Path | Use |
|---|---|---|
| GET | `/products` | Paginated list, search, filters, and sorting |
| GET | `/products/stats` | Dashboard total/active counts |
| GET | `/products/:id` | Populate the edit form |
| POST | `/products` | Create a product |
| PATCH | `/products/:id` | Update a product |
| DELETE | `/products/:id` | Delete a product |
| POST | `/products/images` | Upload one or more image files |
| DELETE | `/products/images` | Delete one stored image by path |
| GET | `/categories` | Populate product category selectors and resolve category names |

There is no Product-specific Next.js route handler or proxy. Browser code calls the configured backend directly. The client does not contain NestJS, MongoDB, or Firebase SDK code; Firebase is observable only through storage-URL path parsing and the image API contract. Backend persistence and upload internals cannot be documented from this client repository.

### User workflow

```text
Admin login / restored session
  ↓ bearer token verified and stored in Redux
Products page
  ↓ GET /categories + GET /products?... 
Create or Edit
  ↓ load categories; edit also GET /products/:id
Select and arrange local images
  ↓ on Save: POST /products/images (when new files exist)
Delete removed stored images (edit only)
  ↓ DELETE /products/images, in parallel per image
POST /products or PATCH /products/:id
  ↓ success redirects with router.replace('/products')
Fresh ProductsList mount → GET /products
```

## 2. Folder Structure

There are no Product-specific `hooks/`, validation-schema files, Redux slices, or standalone service directory. Relevant files are:

| File | Purpose and responsibility | Important imports | Used by |
|---|---|---|---|
| `app/products/page.tsx` | `/products` server page; supplies heading, Add Product link, auth/shell, and Suspense fallback. | `Suspense`, `AuthBoundary`, `DashboardShell`, `ProductsList` | Next.js App Router |
| `app/products/new/page.tsx` | `/products/new` server page; renders the empty form. | `AuthBoundary`, `DashboardShell`, `ProductForm` | Next.js App Router |
| `app/products/[id]/edit/page.tsx` | Async server page; awaits dynamic `id` and passes it as `productMongoId`. | Same as new page | Next.js App Router |
| `components/products/ProductsList.tsx` | Client list controller and UI: URL parsing, categories/products fetching, filters, responsive results, pagination, and deletion dialog. | Next navigation/image/link, API functions/types, Redux token, `Button` | `/products` |
| `components/products/ProductForm.tsx` | Client create/edit form, local validation, payload transformation, previews, image lifecycle, and submission orchestration. | Product/category APIs, `ApiError`, ID/path utilities, Redux token, UI primitives | New and edit routes |
| `lib/api/products.ts` | Product contracts and typed API wrapper functions. | `apiRequest` | List, form, dashboard stats |
| `lib/utils/product-id.ts` | Generates a 10-character alphanumeric internal ID and extracts a Firebase `product_images/` path from a download URL. | Browser `crypto`, `URL` | `ProductForm` |
| `components/dashboard/ProductStats.tsx` | Client widget that loads and displays total/active product counts. | `getProductStats`, Redux token, `Card` | `app/page.tsx` |
| `lib/api/client.ts` | Shared fetch transport, JSON/FormData handling, bearer header, response parsing, and `ApiError`. | API configuration | All Product/category API calls |
| `lib/api/config.ts` | Requires and normalizes `NEXT_PUBLIC_API_URL`; missing configuration throws during module evaluation. | Environment | API client |
| `lib/api/categories.ts` | Defines `Category` and supplies `getCategories`; Product uses `_id`, `name`, and `isActive`. | `apiRequest` | List and form |
| `components/ui/Input.tsx` | Shared labeled input with helper/error accessibility wiring and disabled/error styles. | React input types | Product form |
| `components/ui/Button.tsx` | Shared primary/secondary button with hover, focus, and disabled styles. | React button types | Product list/form/states |
| `components/ui/Card.tsx` | Shared bordered surface used for form sections, variant cards, states, and stats. | React HTML types | Product form/stats |
| `components/auth/AuthBoundary.tsx` | Protects Product routes and redirects to login after auth initialization. | Auth context, Redux auth, router | All Product pages |
| `components/auth/AuthSessionProvider.tsx` | Restores token from local storage, verifies it, and hydrates Redux. | Auth API/storage/slice | Root provider |
| `components/layout/DashboardShell.tsx` | Shared header/sidebar/content layout and logout flow. | Header, Sidebar, auth storage/slice | All Product pages |
| `components/layout/Sidebar.tsx` | Declares the `/products` navigation item and active-path behavior. | Next navigation/link | Dashboard shell |
| `store/slices/authSlice.ts` | Holds authentication, token, and administrator email. No Product data is stored here. | Redux Toolkit | Product components via selectors |
| `store/hooks.ts`, `store/index.ts`, `store/provider.tsx` | Typed Redux access, store setup, and root provider composition. | React Redux/Toolkit | Whole app |
| `app/layout.tsx` | Wraps the app in Redux/auth providers and defines global metadata/font. | `ReduxProvider` | Whole app |
| `app/globals.css` | Tailwind import and Product UI color tokens (`primary`, `success`, `warning`, `danger`, etc.). | Tailwind CSS | Whole app |
| `.env.example` | Shows `NEXT_PUBLIC_API_URL=http://localhost:5000`. | — | Local configuration |
| `next.config.ts` | Default/empty Next configuration; no remote image patterns are configured. | Next config type | Next.js |
| `package.json` | Next 16, React 19, Redux Toolkit, React Redux, Tailwind; no form, Zod, Firebase, or query-cache library. | — | Build/runtime |

## 3. Route Documentation

| Route | Page purpose | Layout/authentication | Data-loading strategy |
|---|---|---|---|
| `/products` | Product management list and Add Product entry point. | `AuthBoundary` → `DashboardShell` titled “Products”. | Server page renders a Suspense boundary; client `ProductsList` reads URL params and concurrently loads categories and products after a Redux token exists. |
| `/products/new` | Create a new store product. | Same protection; shell title “Add Product”. | Empty client state initially; categories load in an abortable effect. Calls occur only after authentication. |
| `/products/[id]/edit` | Edit the product identified by its Mongo-style `_id`. | Same protection; shell title “Edit Product”. | Server page only unwraps the route param. Client form concurrently requests categories and `GET /products/:id`, then populates local state. |

The dashboard route `/` is not a Product CRUD route, but its `ProductStats` widget calls `/products/stats`. There is no `/products/[id]` view route.

## 4. Product List Page

The heading is “Products”, the supporting copy is “Manage your store products.”, and “Add Product” links to `/products/new`.

### Results

At `md` and wider, products render in a table; below `md`, they render as cards. Both use the first array element `product.images?.[0]` as the thumbnail—not the lowest `position` unless the backend already returns ordered images. `next/image` is used with `unoptimized`.

| Display | Source/format |
|---|---|
| Image | First `Product.images` entry; alt is `altText || product.name`; otherwise “No image”. |
| Product | `name`, truncated; optional `productId` beneath it. |
| Category | `_id → name` map from `/categories`; fallback “Unknown category”. |
| Price | `pricing`, formatted as INR using locale `en-IN`, maximum two fraction digits. |
| Status | `status`; active green, draft amber, archived gray, inactive light gray. |
| Availability | `isAvailable` → “Available”/“Unavailable”. |
| Featured | Desktop: “Yes” or em dash. Mobile: appended “· Featured” only when true. |
| Actions | Edit links to `/products/{_id}/edit`; Delete opens a modal. |

While a refresh is in progress and old results exist, the old table/card collection remains visible at `opacity-60`. Actions are not disabled in that collection. Initial loading shows “Loading products...”. The page-level Suspense fallback has the same text while search parameters resolve.

Empty unfiltered data shows “No products found.” and an Add Product link. Filtered/sorted empty data shows “No products match your current filters.” and Clear Filters. Initial failure shows “Unable to load products.” plus Retry. Refresh failure preserves old data and shows “Unable to refresh products.” plus Retry.

### Pagination

Pagination is shown when `pagination.total > 0`. It displays `Showing start–end of total products`, Previous/Next, and up to five page numbers centered approximately around the current page (`current - 2`, clamped at 1). Buttons disable during loading; boundary Previous/Next buttons also disable. Default page size is 20. A URL `limit` is accepted, positive-integer validated, and capped at 100, but there is no page-size control.

## 5. Create Product Page

All fields are controlled React inputs. “Required” below reflects both native HTML markers and custom submission validation; the code has no schema library.

| UI field | Input type | Required | Backend field | Initial value | Placeholder/helper/limits and behavior |
|---|---|---:|---|---|---|
| Product Name | Text | Yes | `name` | `""` | No placeholder; `maxLength=200`; trimmed. |
| Slug | Text | Yes | `slug` | `""` | No placeholder/pattern; `maxLength=220`; trimmed and lowercased only at submit. |
| Short Description | Text | No | `shortDescription` | `""` | `maxLength=500`; omitted when blank. |
| Long Description | Textarea, 5 rows | No | `longDescription` | `""` | No maxlength; omitted when blank. |
| Category | Select | Yes | `category` | `""` | “Loading categories...” then “Select a category”; disabled while loading or on load error. Inactive options remain selectable and gain “(Inactive)”. |
| Tags | Text | No | `tags[]` | `""` | Helper: “Separate multiple tags with commas.” Trimmed, empty entries removed; no count/duplicate rule. |
| New Images | Multiple file | No | Uploaded URLs become `images[]` | none | Accepts JPG/JPEG/PNG/GIF/WEBP; up to 20 **new** files per form state; 10 MB each. |
| New Image Alt Text | Text per preview | No | `images[].altText` | Product name at selection time | Placeholder “Alt text”; blank falls back to current trimmed product name after upload. |
| Product Price | Number | Yes | `pricing` | `""` | `min=0`, `step=any`; converted with `Number`. |
| Variant SKU | Text | Yes per added variant | `variants[].sku` | `""` | Trimmed; no maxlength. |
| Variant Name | Text | Yes per added variant | `variants[].name` | `""` | Trimmed; no maxlength. |
| Variant Price | Number | No | `variants[].price` | `""` | `min=0`, `step=any`; blank omitted. |
| Variant Image URL | Text | No | `variants[].imageUrl` | `""` | Not `type=url`; blank omitted. |
| Variant Active | Checkbox | No | `variants[].isActive` | `true` | Added variants default active. |
| Variant Attribute Name | Text | No | key in `variants[].attributes` | `""` | Placeholder “Color”; pairs with blank keys are discarded. |
| Variant Attribute Value | Text | No | value in `variants[].attributes` | `""` | Placeholder “Red”; trimmed. A nonblank key may retain a blank value. Duplicate keys collapse via `Object.fromEntries`, last value wins. |
| Attribute Name | Text | Required per added row | `attributes[].name` | `""` | Placeholder “Material”; custom validation. |
| Attribute Values | Text, comma-separated | Required/valid per added row | `attributes[].values[]` | empty list | Placeholder “Cotton, Silk, Wool”; every raw comma segment must be nonblank before submit; values then trim/filter. |
| Custom Message / Text | Checkbox | No | `customization.text` | `false` | Boolean. |
| Image Upload feature | Checkbox | No | `customization.images` | `false` | Product capability flag; separate from admin image uploader. |
| Spotify Link | Checkbox | No | `customization.spotifyLink` | `false` | Boolean. |
| SEO Title | Text | No | `seo.title` | `""` | `maxLength=70`; blank omitted. |
| Canonical URL | Text | No | `seo.canonicalUrl` | `""` | Server validates only string type; blank omitted. |
| SEO Description | Textarea, 3 rows | No | `seo.description` | `""` | `maxLength=170`; blank omitted. |
| SEO Keywords | Text | No | `seo.keywords[]` | `""` | Helper “Separate keywords with commas.” Trim/filter; array is always sent. |
| Status | Select | Yes by fixed selection | `status` | `draft` | Options: draft, active, inactive, archived. |
| Is Available | Checkbox | No | `isAvailable` | `true` | Boolean. |
| Is Featured | Checkbox | No | `isFeatured` | `false` | Boolean. |

`productId` is not user-editable. Create generates exactly 10 random characters from `[A-Za-z0-9]` using `crypto.getRandomValues`; the result is regex-checked immediately before creation.

The sticky action bar contains Cancel (`/products`) and Create Product. Submit disables only the submit button, whose text progresses through “Uploading images...” and “Creating product...”. Most other controls remain interactive during submission.

## 6. Edit Product Page

`ProductForm` receives the URL `_id` as `productMongoId`. Once a bearer token exists, one abort controller covers concurrent category and product-detail calls. A successful product response is unwrapped by the API service, populates every scalar field, joins tags/SEO keywords with comma-space, sorts existing images by `position`, converts optional variant numbers to strings, converts variant attribute records to key/value rows, and copies canonical `customization` state.

The whole form is replaced by “Loading product...” during detail loading. A 404 becomes “Product not found.”; every other failure becomes “Unable to load product.” Both expose “Back to products”. There is no in-place retry.

Save uploads pending images, deletes removed stored images, builds a full replacement-style payload, then calls `PATCH /products/:id`. On success it uses `router.replace('/products')`. Cancel is a plain link and performs no save, reset, confirmation, or cleanup callback. There is no dirty tracking, unsaved-change warning, route guard, browser `beforeunload` handler, autosave, or explicit reset button.

## 7. Image Upload System

### Selection and preview

The native multiple file input applies an `accept` hint and `selectImages` enforces MIME type, size, and pending-file count. Valid files get browser blob URLs via `URL.createObjectURL`; these previews are displayed with filename and editable alt text. The file input is reset after each selection, allowing the same file to be chosen again. There is no duplicate-file detection and no drag-and-drop UI.

“Earlier” and “Later” swap adjacent images within the existing and pending groups separately. The first final image is effectively primary, but there is no explicit primary-image field/button. Existing images always precede newly uploaded images in `finalImages`, so a pending image cannot be moved ahead of an existing image.

Removing a pending image revokes its preview URL and removes it locally. Removing an existing image moves it to `removedImages`; the remote delete is deferred until Save. There is no undo UI. Pending preview URLs are revoked on pending removal and successful save, but there is no component-unmount cleanup.

### Upload and storage deletion

`POST /products/images` sends multipart `FormData` with one `productId` field and repeated `images` fields. The browser sets the multipart boundary; the shared client deliberately does not set `Content-Type` for `FormData`. The response `{images: [{url, path}]}` is converted to Product images. Response index is assumed to match input index.

For edit deletion, `getFirebaseImagePath` parses the URL pathname segment after `/o/`, URI-decodes it, and accepts it only if it begins `product_images/`. The resulting paths are deleted concurrently with `Promise.all` via `DELETE /products/images`. The API-returned upload `path` is not retained in Product state.

There is stage text but no byte/percentage progress. Product API failures are classified by canonical error code. The operations are not transactional: an upload can succeed before create/update fails, and remote image deletion occurs before PATCH, potentially leaving storage and the saved product out of sync.

```mermaid
sequenceDiagram
    actor Admin
    participant Form as ProductForm
    participant Browser as Blob preview
    participant API as Backend image API
    participant Storage as Firebase Storage (backend-managed)
    participant ProductAPI as Product API
    Admin->>Form: Select files
    Form->>Form: Validate MIME, size, count
    Form->>Browser: URL.createObjectURL(file)
    Browser-->>Admin: Preview + alt/order controls
    Admin->>Form: Save
    Form->>API: POST /products/images (FormData)
    API->>Storage: Upload (not implemented in this repo)
    Storage-->>API: Stored URL/path
    API-->>Form: { images: [{ url, path }] }
    opt Removed existing images on edit
        Form->>API: DELETE /products/images { path } (parallel)
        API->>Storage: Delete (not implemented in this repo)
    end
    Form->>ProductAPI: POST /products or PATCH /products/:id
    ProductAPI-->>Form: Product
    Form->>Admin: Redirect to /products
```

## 8. Form State Management

The form uses individual `useState` calls plus arrays for variants, attributes, existing/removed/pending images. It does not use React Hook Form, Zod, Redux form state, context, reducers, or uncontrolled refs. Every rendered text/select/checkbox field is controlled.

Submission flow is: prevent native submit → require token and non-pending submit → run `validate()` → set pending state → generate create ID → upload new images → delete marked images on edit → normalize payload → POST/PATCH → revoke pending blob URLs → replace route. On failure it displays an alert and restores the button. Native browser constraints (`required`, number minimum, URL format) run before the submit handler when supported.

There is no reset behavior. Navigating away destroys local state; an edit remount fetches the server value again. URL changes remount `ProductsListContent` through a key, but Product forms have no comparable reset key.

## 9. Validation

| Field/area | Implemented rule | Exact custom error |
|---|---|---|
| Name, slug, category | All must be nonblank/nonempty. | `Product name, slug, and category are required.` |
| Categories | Request must succeed and return at least one category. | `Categories must load before the product can be saved.` |
| Product price | Nonblank, finite numeric conversion, and `>= 0`. | `Enter a valid non-negative product price.` |
| Each variant | Trimmed SKU and name required. | `Every variant requires a SKU and name.` |
| Optional variant prices | When present, finite and `>= 0`. | `Variant prices must be non-negative numbers.` |
| Each product attribute | Nonblank name; values are strings and may be an empty array, matching the server. | `Every attribute requires a name.` |
| Pending image count | `pendingImages + newly selected <= 20`; existing images do not count. | `Select no more than 20 new images.` |
| Image MIME | JPEG, PNG, GIF, or WEBP MIME only. | `Only JPG, JPEG, PNG, GIF, and WEBP images are allowed.` |
| Image size | Each `<= 10 * 1024 * 1024` bytes. | `Each image must be 10 MB or smaller.` |
| Filter price range | If both present, minimum may not exceed maximum. | `Minimum price cannot exceed maximum price.` |
| Generated ID | `/^[A-Za-z0-9]{10}$/`. | `Unable to generate a valid internal product ID.` |
| Deleted image URL | Must parse to `product_images/...`. | `An existing image has an invalid Firebase URL and could not be deleted.` |

HTML caps search at 200, Product name at 200, slug at 220, short description at 500, SEO title at 70, and SEO description at 170; number inputs specify `min=0`. Canonical URL remains a plain string because the server does not validate URL format. No explicit slug pattern, long-description maximum, total persisted-image maximum, tag/keyword/variant/attribute count limit, duplicate tag/SKU/attribute prevention, compare-at-vs-price relationship, or image dimension validation exists client-side. Duplicate slug/SKU is delegated to the backend and handled through `PRODUCT_CONFLICT`.

## 10. API Integration

### Shared transport

`apiRequest<T>` resolves paths against normalized `NEXT_PUBLIC_API_URL`, defaults to GET, sends `Accept: application/json`, JSON-stringifies non-FormData bodies with `Content-Type: application/json`, and attaches the bearer token. It reads the response as text, attempts JSON parsing, returns `null` for an empty response, and throws `ApiError(status, data)` for any non-2xx response. It does not implement timeout, retry, token refresh, 401 redirect, or response runtime validation.

### Requests

| Function | Request | Called by | Handling |
|---|---|---|---|
| `getProducts` | `GET /products?<params>` | `ProductsList` | Abortable. Any non-abort error becomes initial/refresh list error. |
| `getProduct` | `GET /products/{encodeURIComponent(id)}` | Edit form | Abortable. 404 has a specific load message. |
| `getProductStats` | `GET /products/stats` | Dashboard stats | Abortable. Any failure replaces both cards with one error card. |
| `createProduct` | `POST /products` + JSON | Create form | 409/404/400/401 mapped to messages. |
| `updateProduct` | `PATCH /products/{id}` + JSON | Edit form | Same mapping. |
| `deleteProduct` | `DELETE /products/{id}` | List dialog | 404 → “Product was not found.”; otherwise generic delete failure. |
| `uploadProductImages` | `POST /products/images` + multipart | Form submit | Uploads before product write; generic save handling. |
| `deleteProductImage` | `DELETE /products/images` + `{path}` | Edit submit | One request per removed image, parallel. |
| `getCategories` | `GET /categories` | List/form | Controls labels and whether form can save. |

Query keys are `page`, `limit`, `search`, `category`, `status`, `isAvailable`, `isFeatured`, `minPrice`, `maxPrice`, `sortBy`, and `sortOrder`.

### Actual wire-shape examples

Values below are illustrative; property names and shapes are exactly those constructed/consumed by the client.

Create request body:

```json
{
  "productId": "aB3dE5gH7J",
  "name": "Example product",
  "slug": "example-product",
  "category": "CATEGORY_MONGO_ID",
  "pricing": 499,
  "images": [{ "url": "https://storage.example/o/product_images%2Fa.jpg", "altText": "Example product", "position": 0 }],
  "variants": [{ "sku": "EX-RED", "name": "Red", "attributes": { "Color": "Red" }, "price": 499, "isActive": true }],
  "attributes": [{ "name": "Material", "values": ["Cotton"] }],
  "customization": { "text": false, "images": false, "spotifyLink": false },
  "seo": { "keywords": ["example"] },
  "status": "draft",
  "tags": ["gift"],
  "isAvailable": true,
  "isFeatured": false
}
```

PATCH uses the same shape without `productId`. Optional descriptions/SEO strings/variant numbers/image URL are omitted when blank.

All Product success responses wrap their domain payload. The service's `productData()` helper returns the inner `data` value to callers:

```json
{
  "success": true,
  "timestamp": "2026-08-23T12:00:00.000Z",
  "data": {
    "products": [],
    "pagination": { "page": 1, "limit": 20, "total": 0, "totalPages": 0 }
  }
}
```

```json
{
  "products": [{
    "_id": "PRODUCT_MONGO_ID",
    "productId": "aB3dE5gH7J",
    "name": "Example product",
    "slug": "example-product",
    "category": "CATEGORY_MONGO_ID",
    "pricing": 499,
    "status": "active",
    "isAvailable": true,
    "isFeatured": false,
    "createdAt": "2026-08-23T00:00:00.000Z",
    "updatedAt": "2026-08-23T00:00:00.000Z"
  }],
  "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
}
```

```json
{ "images": [{ "url": "https://storage.example/o/product_images%2Fa.jpg", "path": "product_images/a.jpg" }] }
```

```json
{ "path": "product_images/a.jpg" }
```

The wire response for image deletion wraps `{ "message": "...", "path": "product_images/a.jpg" }`; stats wraps `{ "totalProducts": 120, "activeProducts": 85 }`. The API service unwraps both. Create, update, and product delete wrap a `Product`.

Canonical Product errors are not raw strings:

```json
{
  "success": false,
  "timestamp": "2026-08-23T12:00:00.000Z",
  "error": { "code": "PRODUCT_NOT_FOUND", "message": "Product not found" }
}
```

## 11. Data Flow

```text
App Router page (server component)
  ↓ AuthBoundary/DashboardShell (client)
Product client component
  ↓ reads auth.accessToken from Redux
Product/category API wrapper
  ↓ apiRequest + fetch + Bearer header
Configured backend at NEXT_PUBLIC_API_URL
  ↓ backend/storage/database behavior is outside this repository
Typed JSON response (compile-time assertion only)
  ↓ local React state
Responsive UI or redirect/remount
```

Filters flow from controlled draft inputs to `router.push`, then into URL search parameters. `ProductsList` serializes the URL and keys its inner component with that string; navigation therefore remounts local state and triggers a new request. CRUD mutations do not update a client cache: create/update redirect to a fresh list; delete increments `reloadCount` and refetches.

## 12. State Management

Redux has only the `auth` slice. Product components select `state.auth.accessToken`; product entities, queries, drafts, loading flags, messages, and dialogs are local component state. There are no Product actions, reducers, selectors, middleware, RTK Query endpoints, normalized entity storage, persistence, or cache.

This architecture makes the URL the durable list-query state and keeps transient form data local. The source does not state a rationale. Consequences include network fetching on each remount/navigation and loss of unsaved form data on navigation.

## 13. Components Reference

| Component/function | Props | State/events/responsibility | Dependencies |
|---|---|---|---|
| `ProductsList` | none | Reads search params, parses them, keys inner content by serialized query. | `useSearchParams` |
| `ProductsListContent` | `query: ProductQueryParams` | Owns filter draft, API data/states, reload counter, and delete modal; handles submit, clear, retry, and delete. | Products/categories APIs, router, Redux token |
| `ProductResults` | `products`, `categoryNames`, `loading`, `onDelete` | Chooses responsive cards/table and emits selected Product for deletion. | Link, thumbnail, status badge |
| `ProductThumbnail` | `product`, optional `size=48` | First-image/fallback renderer. The `size` affects width/height props; CSS fixes visual size to 48px. | Next Image |
| `StatusBadge` | `status` | Maps status to label/color. | Tailwind classes |
| `ProductPagination` | `pagination`, `loading`, `onPage` | Computes range/pages and emits requested page. | Button |
| `ProductForm` | optional `productMongoId` | Entire create/edit lifecycle and controlled state. | Product/category APIs, utilities, router, Redux token |
| `Section` | `title`, optional `description`, `children` | Consistent card section wrapper. | Card |
| `FieldLabel` | `htmlFor`, `children` | Label styling for non-`Input` controls. | React nodes |
| `ProductStats` | none | Loads stats once per token and renders two cards or one error card. | Stats API, Redux token |

`Input`, `Button`, and `Card` are shared UI components, not Product-specific. Their native props pass through, which is how required/min/maxLength/disabled attributes reach the DOM.

## 14. Types Reference

```ts
type ProductStatus = "draft" | "active" | "inactive" | "archived";
type ProductImage = { url: string; altText?: string; position: number };
type ProductAttribute = { name: string; values: string[] };
type ProductCustomization = { text: boolean; images: boolean; spotifyLink: boolean };
type ProductSeo = {
  title?: string; description?: string; keywords: string[]; canonicalUrl?: string;
};
```

| Type | Purpose |
|---|---|
| `ProductVariant` | SKU/name, record-based attributes, optional prices/image URL, and active flag. |
| `Product` | Canonical read model: required IDs, arrays, `customization`, SEO, ratings/review count, publishing flags, and timestamps. |
| `ProductWriteFields` | Internal complete write contract shared by create/update. |
| `CreateProductPayload` | Write fields plus required generated `productId`. |
| `UpdateProductPayload` | Write fields without `productId`. |
| `ProductQueryParams` | Optional list query contract and allowed sort keys/orders. |
| `ProductsResponse` | `products` plus page/limit/total/totalPages. |
| `ProductStats` | `totalProducts`, `activeProducts`. |
| `UploadedImage` | Upload response entry containing `url` and `path`. |
| `VariantAttributeForm` | Local `{key,value}` representation of API attribute records. |
| `VariantForm` | Local variant representation with numeric fields stored as strings. |
| `PendingImage` | Browser `File`, blob preview URL, and editable alt text. |
| `FilterForm` | String-backed draft values for all filter controls. |

TypeScript is strict, but API responses are cast to `T` without runtime parsing. A malformed backend response can therefore fail later in rendering or state transformation.

## 15. UI Behavior

- Buttons and navigation links define hover/focus styles; disabled shared buttons use reduced opacity and a not-allowed cursor. Inputs show primary border/ring on focus.
- There is no spinner graphic. Loading is conveyed through text, disabled controls, button labels, and results opacity.
- Success feedback exists only for list deletion: “Product deleted successfully.” Create/update immediately redirect without a toast.
- Errors are inline alert/status panels; no toast library is installed.
- Delete opens an accessible modal (`role=dialog`, `aria-modal`, labelled heading). Cancel or clicking the backdrop closes it unless deletion is pending. Escape-key closing and focus trapping are not implemented.
- During deletion both modal buttons are disabled and Delete reads “Deleting...”.
- Preview images are object-cover tiles. Earlier/Later buttons disable at group boundaries.
- No drag-and-drop, animation, autosave, bulk selection, or keyboard image-reordering behavior is implemented.

## 16. Search, Filters & Sorting

| Control | URL/API value | Behavior |
|---|---|---|
| Search | `search` | Max 200 characters; trimmed; request only on Search/Apply submit, not keystroke. No debounce. |
| Category | `category=<Category._id>` | Options from `/categories`. |
| Status | `status` | All, draft, active, inactive, archived. |
| Availability | `isAvailable` | All/true/false. |
| Featured | `isFeatured` | All/true/false. |
| Min/Max Price | `minPrice`, `maxPrice` | Numeric inputs, nonnegative; cross-field range validation. |
| Sort By | `sortBy` | Created Date (`createdAt`), Price (`pricing`), Name (`name`). |
| Sort Order | `sortOrder` | Descending or Ascending. |

Defaults are page 1, limit 20, createdAt descending. Apply resets page to 1 because it spreads `DEFAULT_QUERY`. Clear navigates to an explicit default query. Page changes preserve current parsed filters.

URL parsing sanitizes page to a positive integer (fallback 1), limit likewise then caps at 100, ignores unknown statuses/booleans/sort keys, accepts only nonnegative price conversions, defaults unknown sort order to descending, and retains nonempty search/category verbatim from the URL. Requests trigger after the URL-keyed remount, token availability, delete reload-counter changes, or Retry. Category fetching is once per mounted query component, so every query navigation refetches categories too.

## 17. Error Handling

| Failure | UI response |
|---|---|
| Session verification network/server failure | Whole app shows “Unable to verify your session…”, retains stored session, and offers Try again. |
| Session verification 401 | Clears stored/Redux auth; Product boundary redirects to login. |
| Product list initial failure | “Unable to load products.” + Retry. |
| Product list refresh failure | Retains stale results; “Unable to refresh products.” + Retry. |
| Category list failure on list page | Category selector disabled with “Unable to load categories”; Product results still load. |
| Category failure/zero categories in form | Selector disabled or empty; custom validation prevents saving. |
| Edit detail 404 | “Product not found.” + Back to products. |
| Other edit detail error | “Unable to load product.” + Back to products. |
| Create/update 409 | “Product slug or variant SKU already exists.” |
| Create/update 404 | “Product not found.” |
| Create/update 400 | “Some product data is invalid. Review the form and try again.” |
| Create/update 401 | “Your session is no longer authorized. Please sign in again.” No automatic logout here. |
| Other API/network save failure | “Unable to save the product. Please try again.” |
| Local Error during save | The thrown `Error.message`, including missing canonical `productId` or invalid Firebase URL failures. |
| Delete Product 404 | “Product was not found.” |
| Other delete failure | “Unable to delete product.” Modal remains open. |
| Upload/delete-image failure | Save stops and shows mapped generic/local error. Already completed remote side effects are not rolled back. |

Aborted GET requests are deliberately ignored. `getProductError` safely extracts the canonical code and message from `ApiError.data`. The server provides validation failures as a comma-separated message rather than a per-field object, so the form displays that validation detail in its form-level alert.

## 18. Performance Optimizations

- Product pages are server components until they reach interactive client boundaries, limiting client code at the route wrapper level.
- `/products` wraps `ProductsList` in Suspense for `useSearchParams` compatibility/loading UI.
- GET effects use `AbortController` to cancel stale/unmounted requests; `queueMicrotask` starts the list load after effect setup.
- `loadProducts` is memoized with `useCallback`. No other components/calculations use `memo`, `useMemo`, or virtualization.
- Pagination bounds list payloads (default 20, URL maximum 100).
- Existing results remain rendered during refresh, avoiding a blank transition.
- Images use Next Image sizing/layout but opt out of image optimization with `unoptimized`; `next.config.ts` has no remote patterns.
- There is no API cache, React Query/RTK Query, prefetch orchestration, lazy-loaded Product component, optimistic update, or request deduplication. Categories refetch on every list query remount.

## 19. User Journey

### Create

1. Authenticate, open Products from the sidebar, and choose Add Product.
2. Wait for categories, fill name/slug/category/price and any optional sections.
3. Optionally add variants/attributes and select images; adjust alt text and pending order.
4. Choose Create Product. The client validates, generates `productId`, uploads images, then creates the Product.
5. On success the browser replaces history with `/products`; the list fetches fresh data. No success toast is shown.

### Edit

1. Choose Edit in a card/table row.
2. Wait for details/categories to populate.
3. Change fields; arrange/remove existing images and optionally select new ones.
4. Choose Save Changes. New files upload, removed files delete, and then PATCH saves the final model.
5. Success returns to a freshly loaded list. Cancel returns without confirmation and discards local edits.

### Delete

1. Choose Delete on a result.
2. Confirm the named product in the modal, or cancel/backdrop-click.
3. While pending the modal is locked. Success closes it, shows a green message, and refetches; failure shows a red message and leaves the modal open.

### Search/filter/sort

1. Edit one or more draft controls.
2. Submit Search or Apply Filters; no request occurs while typing.
3. The query moves into the URL, page resets to 1, the inner list remounts, and both categories/products refetch.
4. Paginate while preserving query values, or Clear Filters to restore defaults.

## 20. Developer Notes

- The create flow deliberately uploads before POST because uploads require `productId`; the generated client ID provides it. This can orphan uploaded files if POST fails.
- Edit image removal deletes storage objects before PATCH. If PATCH fails, the persisted Product may still reference deleted images. There is no compensation/transaction.
- `productId` is required by the canonical read model. The form still defensively stops an edit upload if a malformed response omits it.
- Image ordering is two independent groups. New images append after all retained existing images. Positions are rewritten contiguously only during successful submission payload construction.
- The total image count is not capped at 20; only new pending images are. A Product with 20 existing images can add 20 more client-side.
- Backend-returned upload `path` is discarded. Later deletion reconstructs it from the URL, making the flow dependent on Firebase download-URL structure and the `product_images/` prefix.
- `ProductThumbnail` trusts response array order rather than sorting by `position`.
- Canonical Product arrays, SEO, customization, ratings, review count, `productId`, and timestamps are required in the client read type. Responses are compile-time typed but not runtime schema-validated.
- Product category values are typed as strings. If the backend starts returning a populated category object, edit currently resets category to blank and list lookup reports Unknown category.
- List URL state is shareable/bookmarkable. Filter draft edits are not reflected in the URL until submit.
- Product failures are classified by canonical error code. `VALIDATION_ERROR` displays the server's combined validation message; `UNAUTHORIZED` clears auth and redirects; not-found/conflict/internal failures receive their dedicated UI behavior.
- No tests target Product components, API wrappers, validation, image ordering, or utilities in the inspected repository.
- No TODO/FIXME markers were found in Product-related code. The limitations above are observed implementation gaps, not declared roadmap items.
- The source currently contains visibly mojibaked punctuation in some list strings (`Â·`, `â€”`, `â€“` depending on file decoding). Treat this as an encoding issue when maintaining UI copy.
- `NEXT_PUBLIC_API_URL` is mandatory and browser-visible. `BACKEND_URL` exists in `.env.example` but is not used by the Product API client.
