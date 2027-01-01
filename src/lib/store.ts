"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ChatMessage } from "./types";

interface AppState {
  /** Destination ids the student bookmarked. */
  saved: string[];
  /** Recently viewed destination ids (most recent first). */
  recent: string[];
  /** Recent search queries (most recent first, max 6). */
  recentSearches: string[];
  /** Completed first-day checklist step ids. */
  firstDayDone: Record<string, boolean>;
  /** Whether the first-visit welcome card has been dismissed. */
  welcomeDismissed: boolean;
  /** Companion conversation kept between visits. */
  companionMessages: ChatMessage[];

  toggleSaved: (id: string) => void;
  addRecent: (id: string) => void;
  addSearch: (query: string) => void;
  removeSearch: (query: string) => void;
  clearRecent: () => void;
  toggleFirstDayStep: (id: string) => void;
  resetFirstDay: () => void;
  dismissWelcome: () => void;
  setCompanionMessages: (messages: ChatMessage[]) => void;
  clearCompanion: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      saved: [],
      recent: [],
      recentSearches: [],
      firstDayDone: {},
      welcomeDismissed: false,
      companionMessages: [],

      toggleSaved: (id) =>
        set((state) => ({
          saved: state.saved.includes(id) ? state.saved.filter((x) => x !== id) : [id, ...state.saved],
        })),
      addRecent: (id) =>
        set((state) => ({
          recent: [id, ...state.recent.filter((x) => x !== id)].slice(0, 8),
        })),
      addSearch: (query) =>
        set((state) => {
          const cleaned = query.trim();
          if (!cleaned) return state;
          return {
            recentSearches: [cleaned, ...state.recentSearches.filter((q) => q.toLowerCase() !== cleaned.toLowerCase())].slice(0, 6),
          };
        }),
      removeSearch: (query) =>
        set((state) => ({ recentSearches: state.recentSearches.filter((q) => q !== query) })),
      clearRecent: () => set({ recent: [], recentSearches: [] }),
      toggleFirstDayStep: (id) =>
        set((state) => ({ firstDayDone: { ...state.firstDayDone, [id]: !state.firstDayDone[id] } })),
      resetFirstDay: () => set({ firstDayDone: {} }),
      dismissWelcome: () => set({ welcomeDismissed: true }),
      setCompanionMessages: (messages) => set({ companionMessages: messages.slice(-30) }),
      clearCompanion: () => set({ companionMessages: [] }),
    }),
    {
      name: "campusly-student-v1",
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
);
