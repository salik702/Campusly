"use client";

import dynamic from "next/dynamic";
import { Loader2 } from "lucide-react";

/**
 * Client-only wrapper around Leaflet (Leaflet needs `window`).
 * Shows a skeleton while the map bundle loads.
 */
const CampusMap2D = dynamic(() => import("./CampusMap2D.impl"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center bg-ink-900">
      <span className="inline-flex items-center gap-2 text-xs font-medium text-mist-300">
        <Loader2 className="h-4 w-4 animate-spin text-sky-300" aria-hidden /> Loading map…
      </span>
    </div>
  ),
});

export default CampusMap2D;
export type { CampusMap2DProps } from "./CampusMap2D.impl";
