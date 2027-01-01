"use client";

import { Clock, Search, Sparkles, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { POPULAR_SEARCHES, suggestionsFor } from "@/lib/search";
import { useAppStore } from "@/lib/store";
import { useHasMounted } from "@/lib/use-mounted";
import type { CampusData } from "@/lib/types";

export function SmartSearch({
  data,
  value,
  onChange,
  onSubmit,
  placeholder = "Try “where is the cafeteria?” or “HBS lab”",
  size = "lg",
  autoFocus = false,
  showPopular = true,
}: {
  data: CampusData;
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  placeholder?: string;
  size?: "lg" | "md";
  autoFocus?: boolean;
  showPopular?: boolean;
}) {
  const mounted = useHasMounted();
  const recentSearches = useAppStore((s) => s.recentSearches);
  const addSearch = useAppStore((s) => s.addSearch);
  const removeSearch = useAppStore((s) => s.removeSearch);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const suggestions = useMemo(() => {
    const items = suggestionsFor(data, value, 6).filter((s) => s.toLowerCase() !== value.trim().toLowerCase());
    return items.slice(0, 5);
  }, [data, value]);

  const options = useMemo(() => {
    if (value.trim().length > 0) return suggestions;
    return [...new Set([...(mounted ? recentSearches : []), ...suggestions])].slice(0, 6);
  }, [value, suggestions, recentSearches, mounted]);

  useEffect(() => {
    const onDocMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const commit = (query: string) => {
    const cleaned = query.trim();
    if (!cleaned) return;
    addSearch(cleaned);
    onChange(cleaned);
    onSubmit(cleaned);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((index) => Math.min(options.length - 1, index + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(-1, index - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (open && activeIndex >= 0 && options[activeIndex]) commit(options[activeIndex]);
      else commit(value);
    } else if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          commit(value);
        }}
      >
        <div
          className={`flex items-center gap-3 rounded-2xl border border-sky-300/20 bg-ink-950/75 shadow-[0_18px_60px_-28px_rgba(14,165,233,0.55)] backdrop-blur-xl transition focus-within:border-sky-300/60 focus-within:shadow-[0_18px_60px_-24px_rgba(56,189,248,0.65)] ${
            size === "lg" ? "px-4 py-2 sm:px-5" : "px-3.5 py-1.5"
          }`}
        >
          <Search className={`shrink-0 text-sky-300 ${size === "lg" ? "h-5 w-5" : "h-4 w-4"}`} aria-hidden />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
            aria-label="Search campus places"
            autoComplete="off"
            autoFocus={autoFocus}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`min-w-0 flex-1 bg-transparent text-mist-100 placeholder:text-mist-500 focus:outline-none ${
              size === "lg" ? "py-2.5 text-[15px]" : "py-2 text-sm"
            }`}
          />
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange("");
                inputRef.current?.focus();
              }}
              className="grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-lg text-mist-400 transition hover:bg-white/6 hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          <button type="submit" className={`btn-primary shrink-0 ${size === "lg" ? "px-4 py-2.5" : "px-3.5 py-2 text-xs"}`}>
            <Sparkles className="h-4 w-4" aria-hidden />
            <span className={size === "lg" ? "" : "hidden sm:inline"}>Find</span>
          </button>
        </div>
      </form>

      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-label="Search suggestions"
          className="glass absolute inset-x-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-2xl border-white/12 p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.85)]"
        >
          {value.trim() === "" && mounted && recentSearches.length > 0 ? (
            <div className="mb-1">
              <div className="flex items-center justify-between px-2.5 pt-1.5 pb-1">
                <span className="text-[10px] font-bold tracking-[0.16em] text-mist-400 uppercase">Recent searches</span>
              </div>
              <div className="flex flex-wrap gap-1.5 px-2 pb-2">
                {recentSearches.map((query) => (
                  <span
                    key={query}
                    className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/4 py-1 pr-1 pl-2.5 text-xs text-mist-200"
                  >
                    <button type="button" onClick={() => commit(query)} className="inline-flex cursor-pointer items-center gap-1.5 hover:text-white">
                      <Clock className="h-3 w-3 text-mist-400" aria-hidden /> {query}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSearch(query)}
                      aria-label={`Remove recent search ${query}`}
                      className="grid h-4.5 w-4.5 cursor-pointer place-items-center rounded-full text-mist-400 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-3 w-3" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {options.length > 0 ? (
            <ul>
              {options.map((option, index) => (
                <li key={option} role="option" id={`${listId}-option-${index}`} aria-selected={activeIndex === index}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => commit(option)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                      activeIndex === index ? "bg-sky-400/14 text-white" : "text-mist-200 hover:bg-white/5"
                    }`}
                  >
                    <Search className="h-3.5 w-3.5 shrink-0 text-sky-300" aria-hidden />
                    <span className="truncate">{option}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-3 py-3 text-xs text-mist-400">No suggestions — press Enter to search anyway.</p>
          )}

          {showPopular && value.trim() === "" ? (
            <div className="mt-1 border-t border-white/6 px-2 pt-2.5 pb-1">
              <p className="px-1 text-[10px] font-bold tracking-[0.16em] text-mist-400 uppercase">Popular right now</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {POPULAR_SEARCHES.slice(0, 6).map((item) => (
                  <button key={item.label} type="button" onClick={() => commit(item.query)} className="chip">
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
