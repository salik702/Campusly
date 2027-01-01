import {
  BadgeCheck,
  Bath,
  BookOpen,
  Building2,
  CircleHelp,
  DoorOpen,
  FlaskConical,
  GraduationCap,
  Landmark,
  MapPin,
  Presentation,
  TriangleAlert,
  Trophy,
  Users,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { VerificationStatus } from "./types";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  building: Building2,
  presentation: Presentation,
  flask: FlaskConical,
  book: BookOpen,
  landmark: Landmark,
  utensils: UtensilsCrossed,
  users: Users,
  trophy: Trophy,
  bath: Bath,
  gate: DoorOpen,
  pin: MapPin,
};

export const CATEGORY_FALLBACK_ICON: LucideIcon = GraduationCap;

export function categoryIcon(name: string): LucideIcon {
  return CATEGORY_ICONS[name] ?? CATEGORY_FALLBACK_ICON;
}

export interface StatusMeta {
  label: string;
  short: string;
  description: string;
  badgeClass: string;
  dotClass: string;
  hex: string;
  icon: LucideIcon;
}

export const STATUS_META: Record<VerificationStatus, StatusMeta> = {
  verified: {
    label: "Verified",
    short: "Verified",
    description: "Confirmed from public sources and/or clear photo evidence.",
    badgeClass: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    dotClass: "bg-emerald-400",
    hex: "#34d399",
    icon: BadgeCheck,
  },
  estimated: {
    label: "Estimated",
    short: "Estimated",
    description: "Existence is photo-confirmed; position, name or outline is approximate.",
    badgeClass: "border-amber-300/30 bg-amber-300/10 text-amber-200",
    dotClass: "bg-amber-300",
    hex: "#fbbf24",
    icon: TriangleAlert,
  },
  demonstration: {
    label: "Demo placeholder",
    short: "Demo",
    description: "Shown so the app can be explored; the real location is not verified.",
    badgeClass: "border-fuchsia-300/30 bg-fuchsia-300/10 text-fuchsia-200",
    dotClass: "bg-fuchsia-300",
    hex: "#e879f9",
    icon: FlaskConical,
  },
  unverified: {
    label: "Not verified",
    short: "Unverified",
    description: "Listed for reference only — not mapped and no route can be drawn.",
    badgeClass: "border-slate-400/30 bg-slate-400/10 text-slate-300",
    dotClass: "bg-slate-400",
    hex: "#94a3b8",
    icon: CircleHelp,
  },
};

export const STATUS_ORDER: VerificationStatus[] = ["verified", "estimated", "demonstration", "unverified"];
