"use client";

import { useEffect } from "react";
import { useState } from "react";

/**
 * Returns true only after the component has mounted on the client.
 * Use it to safely render localStorage-backed state without hydration mismatches.
 */
export function useHasMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time hydration flag
    setMounted(true);
  }, []);
  return mounted;
}
