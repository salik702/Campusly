"use client";

import { AlertTriangle, ImageOff, Loader2, RefreshCw, SearchX } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CATEGORY_FALLBACK_ICON, CATEGORY_ICONS, STATUS_META } from "@/lib/categories";
import type { CategoryId, CampusPhoto, VerificationStatus } from "@/lib/types";

export function StatusBadge({ status, className = "" }: { status: VerificationStatus; className?: string }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <span className={`badge ${meta.badgeClass} ${className}`} title={meta.description}>
      <Icon className="h-3 w-3" aria-hidden />
      {meta.label}
    </span>
  );
}

export function CategoryBadge({ category, icon, color }: { category: string; icon?: string; color?: string }) {
  const Icon = CATEGORY_ICONS[icon ?? "pin"] ?? CATEGORY_FALLBACK_ICON;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/4 px-2.5 py-1 text-[11px] font-semibold text-mist-200">
      <Icon className="h-3 w-3" style={color ? { color } : undefined} aria-hidden />
      {category}
    </span>
  );
}

/**
 * Photograph with a graceful fallback if the image is missing or fails to load.
 * Photos are pre-optimised WebP files served from /public.
 */
export function Photo({
  photo,
  alt,
  className = "",
  imgClassName = "",
  sizes = "(max-width: 768px) 100vw, 420px",
  priority = false,
}: {
  photo: Pick<CampusPhoto, "src" | "title">;
  alt?: string;
  className?: string;
  imgClassName?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`relative overflow-hidden bg-ink-800 ${className}`}>
      {failed ? (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-mist-400">
          <ImageOff className="h-5 w-5" aria-hidden />
          <span className="px-2 text-center text-[11px]">Photo unavailable</span>
        </div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- static pre-optimised WebP, no loader needed
        <img
          src={photo.src}
          alt={alt ?? photo.title}
          sizes={sizes}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover ${imgClassName}`}
        />
      )}
    </div>
  );
}

export function Spinner({ className = "h-4 w-4" }: { className?: string }) {
  return <Loader2 className={`animate-spin ${className}`} aria-hidden />;
}

export function LoadingPanel({ label = "Loading campus data…" }: { label?: string }) {
  return (
    <div className="panel flex min-h-[280px] flex-col items-center justify-center gap-4 p-10 text-center" role="status" aria-live="polite">
      <div className="relative grid h-14 w-14 place-items-center rounded-2xl border border-sky-300/20 bg-sky-400/10">
        <Spinner className="h-6 w-6 text-sky-300" />
      </div>
      <div>
        <p className="font-display text-base font-semibold text-white">{label}</p>
        <p className="muted mt-1 text-xs">Fetching buildings, walkways and photos.</p>
      </div>
    </div>
  );
}

export function ErrorPanel({
  title = "Something went wrong",
  message,
  onRetry,
  action,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  action?: ReactNode;
}) {
  return (
    <div className="panel flex min-h-[240px] flex-col items-center justify-center gap-4 p-8 text-center" role="alert">
      <div className="grid h-14 w-14 place-items-center rounded-2xl border border-rose-400/25 bg-rose-500/10 text-rose-300">
        <AlertTriangle className="h-6 w-6" aria-hidden />
      </div>
      <div className="max-w-md">
        <p className="font-display text-lg font-semibold text-white">{title}</p>
        <p className="muted mt-1.5">{message}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn-secondary">
            <RefreshCw className="h-4 w-4" aria-hidden /> Try again
          </button>
        ) : null}
        {action}
      </div>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: {
  icon?: ReactNode;
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-6 py-10 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl border border-sky-300/15 bg-sky-400/8 text-sky-300">
        {icon ?? <SearchX className="h-5 w-5" aria-hidden />}
      </div>
      <div className="max-w-sm">
        <p className="font-display text-base font-semibold text-white">{title}</p>
        <p className="muted mt-1 text-sm">{message}</p>
      </div>
      {action}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`flex cursor-pointer items-start gap-3 ${disabled ? "cursor-not-allowed opacity-50" : ""}`}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition ${
          checked ? "border-sky-300/60 bg-sky-400/70" : "border-white/15 bg-white/8"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
      <span>
        <span className="block text-sm font-semibold text-mist-100">{label}</span>
        {description ? <span className="mt-0.5 block text-xs leading-relaxed text-mist-400">{description}</span> : null}
      </span>
    </label>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = "left",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: "left" | "center";
}) {
  return (
    <div className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}>
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h2 className="section-title mt-3">{title}</h2>
      {description ? <p className="mt-3 text-[15px] leading-relaxed text-mist-300">{description}</p> : null}
    </div>
  );
}

export function CategoryIconBubble({ icon, color, size = "md" }: { icon: string; color?: string; size?: "sm" | "md" | "lg" }) {
  const Icon = CATEGORY_ICONS[icon] ?? CATEGORY_FALLBACK_ICON;
  const dims = size === "lg" ? "h-12 w-12 rounded-2xl" : size === "sm" ? "h-8 w-8 rounded-lg" : "h-10 w-10 rounded-xl";
  const iconDims = size === "lg" ? "h-5.5 w-5.5" : size === "sm" ? "h-3.5 w-3.5" : "h-4.5 w-4.5";
  return (
    <span
      className={`grid shrink-0 place-items-center border ${dims}`}
      style={{
        color: color ?? "#7dd3fc",
        borderColor: `${color ?? "#7dd3fc"}33`,
        background: `${color ?? "#7dd3fc"}14`,
      }}
    >
      <Icon className={iconDims} aria-hidden />
    </span>
  );
}

export function CategoryIconFor({ categoryId, categories }: { categoryId: CategoryId; categories: { id: string; icon: string; color: string }[] }) {
  const category = categories.find((c) => c.id === categoryId);
  return <CategoryIconBubble icon={category?.icon ?? "pin"} color={category?.color} />;
}
