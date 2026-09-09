// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/client";
import { OrderStatusEditor } from "./OrderStatusEditor";

vi.mock("@/lib/api/config", () => ({ API_BASE_URL: "https://api.example.com" }));

afterEach(() => cleanup());

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("order status editor", () => {
  it("enables save only for changes and sends only changed fields", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <OrderStatusEditor
        status="pending"
        paymentStatus="pending"
        onSave={onSave}
      />,
    );

    expect(
      (screen.getByRole("button", { name: "Save Changes" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText("Order Status"), "confirmed");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(onSave).toHaveBeenCalledWith({ status: "confirmed" });
  });

  it("blocks duplicate submissions and shows backend failures", async () => {
    const request = deferred();
    const onSave = vi.fn().mockReturnValue(request.promise);
    const { rerender } = render(
      <OrderStatusEditor status="pending" paymentStatus="pending" onSave={onSave} />,
    );
    await userEvent.selectOptions(screen.getByLabelText("Payment Status"), "paid");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    expect(
      (screen.getByRole("button", { name: "Saving..." }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.submit(screen.getByRole("button", { name: "Saving..." }).closest("form")!);
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => request.resolve());

    rerender(
      <OrderStatusEditor
        status="pending"
        paymentStatus="pending"
        onSave={vi.fn().mockRejectedValue(new ApiError(400, { message: "Validation failed" }))}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText("Order Status"), "failed");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Validation failed",
    );
  });
});
