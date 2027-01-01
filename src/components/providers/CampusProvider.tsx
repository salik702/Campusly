"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CampusData } from "@/lib/types";

interface CampusContextValue {
  data: CampusData | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  /** Replaces local data after a successful admin save without refetching. */
  applyData: (data: CampusData) => void;
}

const CampusContext = createContext<CampusContextValue | null>(null);

export function CampusProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<CampusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/campus", { cache: "no-store" });
      const payload = (await response.json()) as { ok?: boolean; data?: CampusData; error?: string };
      if (!response.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error ?? `Campus data request failed (HTTP ${response.status}).`);
      }
      setData(payload.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load campus data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    void reload();
  }, [reload]);

  const applyData = useCallback((next: CampusData) => {
    setData(next);
    setError(null);
  }, []);

  const value = useMemo<CampusContextValue>(
    () => ({ data, loading, error, reload, applyData }),
    [data, loading, error, reload, applyData],
  );

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>;
}

export function useCampus(): CampusContextValue {
  const context = useContext(CampusContext);
  if (!context) throw new Error("useCampus must be used inside <CampusProvider>.");
  return context;
}
