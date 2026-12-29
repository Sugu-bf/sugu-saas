import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const api = vi.hoisted(() => ({ fetchOrderCounts: vi.fn() }));
vi.mock("../api", () => api);
vi.mock("../sale", () => ({}));
const { OrdersToHandleBadge } = await import("../components/nav-badge");

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrdersToHandleBadge />
    </QueryClientProvider>,
  );

describe("OrdersToHandleBadge", () => {
  beforeEach(() => api.fetchOrderCounts.mockReset());

  it("adds the orders to confirm and to prepare, and says it aloud", async () => {
    api.fetchOrderCounts.mockResolvedValue({ total: 40, byStatus: { pending: 3, confirmed: 2, delivered: 35 } });
    show();
    expect(await screen.findByText("5")).toBeInTheDocument();
    expect(screen.getByText(/5 commandes en attente/)).toHaveClass("sr-only");
  });

  it("shows nothing when nothing waits, nor when the count is not known", async () => {
    api.fetchOrderCounts.mockResolvedValueOnce({ total: 35, byStatus: { delivered: 35 } }).mockRejectedValueOnce(new Error("offline"));
    for (let time = 1; time <= 2; time++) {
      const { container, unmount } = show();
      await vi.waitFor(() => expect(api.fetchOrderCounts).toHaveBeenCalledTimes(time));
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});
