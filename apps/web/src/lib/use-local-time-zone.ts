"use client";

import { useSyncExternalStore } from "react";
import { getBrowserTimeZone } from "./browser-time-zone";

const subscribe = () => () => {};
const getServerSnapshot = () => "UTC";

// Uses UTC during SSR/hydration and the browser time zone on the client without hydration mismatch.
export function useLocalTimeZone(override?: string | null): string {
  const browserTimeZone = useSyncExternalStore(
    subscribe,
    getBrowserTimeZone,
    getServerSnapshot,
  );
  return override ?? browserTimeZone;
}
