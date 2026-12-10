import { describe, expect, it, vi } from "vitest";
import { act, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { setTestLocale } from "@/tests/intl";
import { LocaleQuerySync } from "./locale-sync";

// Query keys do not carry the language: a new language must not show the
// answers written in the former one.

function OnScreen({ fetch }: { fetch: () => Promise<string> }) {
  const query = useQuery({ queryKey: ["on-screen"], queryFn: fetch, staleTime: Infinity });
  return <p>{query.data}</p>;
}

describe("LocaleQuerySync", () => {
  it("refetches what is on screen and forgets the rest when the language changes", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["elsewhere"], "Bonjour");
    const fetch = vi.fn(async () => "texte");
    const ui = () => (
      <QueryClientProvider client={client}>
        <LocaleQuerySync />
        <OnScreen fetch={fetch} />
      </QueryClientProvider>
    );
    const { rerender } = render(ui());
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    // Same language: nothing happens.
    rerender(ui());
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(["elsewhere"])).toBe("Bonjour");

    act(() => setTestLocale("en"));
    rerender(ui());
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(client.getQueryData(["elsewhere"])).toBeUndefined();
  });
});
