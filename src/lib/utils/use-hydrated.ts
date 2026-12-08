"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * False in the HTML sent by the server and while it is being hydrated, true
 * once React handles the page. A form holding a password keeps its submit
 * button disabled until then: submitted natively before hydration, it was sent
 * as a GET with the e-mail and the password in the address (UAT-004).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
