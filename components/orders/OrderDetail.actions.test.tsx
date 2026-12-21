// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Order } from "@/lib/api/orders";
import { formatOrderDetailsText } from "@/lib/utils/format-order-details-text";
import { OrderDetail } from "./OrderDetail";

const mocks = vi.hoisted(() => ({ getOrder: vi.fn(), useAppSelector: vi.fn() }));
vi.mock("@/lib/api/config", () => ({ API_BASE_URL: "https://api.example.com" }));
vi.mock("@/lib/api/orders", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/api/orders")>()), getOrder: mocks.getOrder }));
vi.mock("@/store/hooks", () => ({ useAppSelector: mocks.useAppSelector }));
vi.mock("./OrderStatusEditor", () => ({ OrderStatusEditor: () => <div /> }));

const order: Order = { orderNumber: "ORD-42", status: "confirmed", customer: { customerName: "Asha" }, pricing: { grandTotal: 120 }, payment: { method: "cod" } };
let downloadClick: ReturnType<typeof vi.spyOn>;
let createUrl: ReturnType<typeof vi.fn<(obj: Blob | MediaSource) => string>>;
let revokeUrl: ReturnType<typeof vi.fn<(url: string) => void>>;

beforeEach(() => {
  mocks.useAppSelector.mockReturnValue("token");
  mocks.getOrder.mockResolvedValue(order);
  createUrl = vi.fn<(obj: Blob | MediaSource) => string>().mockReturnValue("blob:order");
  revokeUrl = vi.fn<(url: string) => void>();
  URL.createObjectURL = createUrl;
  URL.revokeObjectURL = revokeUrl;
  downloadClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  Object.defineProperty(navigator, "canShare", { configurable: true, value: undefined });
  Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
});

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

async function load() {
  render(<OrderDetail orderNumber="ORD-42" />);
  await screen.findByRole("heading", { name: "#ORD-42" });
}

describe("order detail actions", () => {
  it("shares a text file when file sharing is supported", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const canShare = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "canShare", { configurable: true, value: canShare });
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Share .txt" }));
    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    const file = share.mock.calls[0][0].files[0] as File;
    expect(file.name).toBe("order-ORD-42.txt");
    expect(file.type).toBe("text/plain;charset=utf-8");
    expect(canShare).toHaveBeenCalledWith({ files: [file] });
    expect(await file.text()).toBe(formatOrderDetailsText(order));
    expect(createUrl).not.toHaveBeenCalled();
    expect(downloadClick).not.toHaveBeenCalled();
  });

  it("downloads the text file when native file sharing is unavailable", async () => {
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Share .txt" }));
    await waitFor(() => expect(downloadClick).toHaveBeenCalledOnce());
    const link = downloadClick.mock.instances[0] as HTMLAnchorElement;
    expect(link.download).toBe("order-ORD-42.txt");
    expect(link.href).toBe("blob:order");
    expect(createUrl.mock.calls[0][0]).toBeInstanceOf(Blob);
    await waitFor(() => expect(revokeUrl).toHaveBeenCalledWith("blob:order"));
    expect(screen.getByRole("status").textContent).toContain("downloaded");
  });

  it("downloads when the browser rejects the file sharing probe", async () => {
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => { throw new Error("Unsupported"); } });
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Share .txt" }));
    await waitFor(() => expect(downloadClick).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("copies the same text without creating or downloading a file", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Copy details" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(formatOrderDetailsText(order)));
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("copied");
    expect(createUrl).not.toHaveBeenCalled();
    expect(downloadClick).not.toHaveBeenCalled();
  });

  it("uses the legacy clipboard fallback without downloading", async () => {
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", { configurable: true, value: execCommand });
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Copy details" }));
    await waitFor(() => expect(execCommand).toHaveBeenCalledWith("copy"));
    expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy();
    expect(createUrl).not.toHaveBeenCalled();
  });

  it("reports a download failure", async () => {
    createUrl.mockImplementation(() => { throw new Error("Failed"); });
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Share .txt" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Could not share or download");
    expect(downloadClick).not.toHaveBeenCalled();
  });

  it("ignores share cancellation and reports share and clipboard failures", async () => {
    const share = vi.fn().mockRejectedValueOnce(new DOMException("Cancelled", "AbortError")).mockRejectedValueOnce(new Error("Failed"));
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    await load();
    await userEvent.click(screen.getByRole("button", { name: "Share .txt" }));
    await waitFor(() => expect(share).toHaveBeenCalledOnce());
    expect(screen.queryByRole("alert")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Share .txt" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Could not share");

    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) } });
    await userEvent.click(screen.getByRole("button", { name: "Copy details" }));
    expect((await screen.findByRole("alert")).textContent).toContain("clipboard permissions");
    expect(createUrl).not.toHaveBeenCalled();
  });
});
