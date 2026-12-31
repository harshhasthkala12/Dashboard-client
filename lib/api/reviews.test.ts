import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createReview,
  deleteReview,
  getReviews,
  moderateReview,
  updateReview,
  uploadReviewImages,
} from "./reviews";

vi.mock("./config", () => ({ API_BASE_URL: "https://api.example.com" }));

afterEach(() => vi.unstubAllGlobals());

describe("admin reviews API", () => {
  it("sends pagination and filters to the admin list", async () => {
    const response = { reviews: [], total: 0, pagination: { page: 2, limit: 20, total: 0, totalPages: 0 } };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(response)));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    expect(await getReviews({ page: 2, limit: 20, product_id: "product", customer_name: "Asha" }, "token", controller.signal)).toEqual(response);

    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe("/reviews/admin");
    expect(Object.fromEntries(new URL(url).searchParams)).toEqual({ page: "2", limit: "20", product_id: "product", customer_name: "Asha" });
    expect(options.headers.get("Authorization")).toBe("Bearer token");
    expect(options.signal).toBe(controller.signal);
  });

  it("uses the admin create route and preserves optional customer association", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);

    await createReview({ product_id: "product", customer_id: "customer", rating: 5, comment: "Lovely" }, "token");

    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe("/reviews/admin");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual({ product_id: "product", customer_id: "customer", rating: 5, comment: "Lovely" });
  });

  it("uses PUT and DELETE for an encoded review ID", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response("{}")));
    vi.stubGlobal("fetch", fetchMock);

    await updateReview("review/id", { rating: 4 }, "token");
    await deleteReview("review/id", "token");

    expect(new URL(fetchMock.mock.calls[0][0]).pathname).toBe("/reviews/review%2Fid");
    expect(fetchMock.mock.calls[0][1].method).toBe("PUT");
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });

  it("approves a review through the authenticated status route", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await moderateReview("review/id", "approved", "token");
    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe("/reviews/review%2Fid/status");
    expect(options.method).toBe("PATCH");
    expect(JSON.parse(options.body)).toEqual({ status: "approved" });
    expect(options.headers.get("Authorization")).toBe("Bearer token");
  });

  it("uploads images as multipart data with the dashboard token", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ images: [{ url: "https://example.com/image", path: "review_images/image" }] })));
    vi.stubGlobal("fetch", fetchMock);
    const file = new File(["image"], "photo.png", { type: "image/png" });

    const result = await uploadReviewImages([file], "token");

    const [url, options] = fetchMock.mock.calls[0];
    expect(new URL(url).pathname).toBe("/reviews/images");
    expect(options.method).toBe("POST");
    expect(options.body.getAll("images")).toEqual([file]);
    expect(options.headers.get("Content-Type")).toBeNull();
    expect(options.headers.get("Authorization")).toBe("Bearer token");
    expect(result.images[0].url).toBe("https://example.com/image");
  });
});
