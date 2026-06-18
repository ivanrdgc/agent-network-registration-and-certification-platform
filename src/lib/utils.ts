import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null) return "0";
  return new Intl.NumberFormat("en-US").format(n);
}

export function formatUsd(n: number | null | undefined): string {
  if (n == null) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

/** Lifecycle status -> human label + tailwind classes for badges. */
export const LIFECYCLE_META: Record<
  string,
  { label: string; classes: string; dot: string }
> = {
  discovered: {
    label: "Discovered",
    classes: "bg-slate-100 text-slate-600 border-slate-200",
    dot: "bg-slate-400",
  },
  registered: {
    label: "Registered",
    classes: "bg-blue-50 text-blue-700 border-blue-200",
    dot: "bg-blue-500",
  },
  in_review: {
    label: "In Review",
    classes: "bg-amber-50 text-amber-700 border-amber-200",
    dot: "bg-amber-500",
  },
  changes_requested: {
    label: "Changes Requested",
    classes: "bg-orange-50 text-orange-700 border-orange-200",
    dot: "bg-orange-500",
  },
  certified: {
    label: "Certified",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dot: "bg-emerald-500",
  },
  rejected: {
    label: "Rejected",
    classes: "bg-red-50 text-red-700 border-red-200",
    dot: "bg-red-500",
  },
  deprecated: {
    label: "Deprecated",
    classes: "bg-zinc-100 text-zinc-500 border-zinc-200",
    dot: "bg-zinc-400",
  },
  suspended: {
    label: "Suspended",
    classes: "bg-rose-50 text-rose-700 border-rose-200",
    dot: "bg-rose-500",
  },
};

export const CERT_STATUS_META: Record<
  string,
  { label: string; classes: string }
> = {
  in_review: { label: "In Review", classes: "bg-amber-50 text-amber-700 border-amber-200" },
  changes_requested: {
    label: "Changes Requested",
    classes: "bg-orange-50 text-orange-700 border-orange-200",
  },
  certified: { label: "Certified", classes: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  rejected: { label: "Rejected", classes: "bg-red-50 text-red-700 border-red-200" },
};

export const CHECK_RESULT_META: Record<
  string,
  { label: string; classes: string; dot: string }
> = {
  pass: { label: "Pass", classes: "text-emerald-700", dot: "bg-emerald-500" },
  partial: { label: "Partial", classes: "text-amber-700", dot: "bg-amber-500" },
  fail: { label: "Fail", classes: "text-red-700", dot: "bg-red-500" },
  blocked: { label: "Blocked", classes: "text-rose-700", dot: "bg-rose-500" },
  na: { label: "N/A", classes: "text-slate-500", dot: "bg-slate-300" },
};

export const CHANNEL_LABELS: Record<string, string> = {
  asana: "Asana",
  api: "API",
  cli: "CLI",
  schedule: "Schedule",
  web: "Web",
};

export function lifecycleMeta(status: string) {
  return (
    LIFECYCLE_META[status] ?? {
      label: status,
      classes: "bg-slate-100 text-slate-600 border-slate-200",
      dot: "bg-slate-400",
    }
  );
}

export function titleCase(s: string): string {
  return s
    .replace(/[-_]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function scoreColor(score: number | null | undefined): string {
  if (score == null) return "text-slate-500";
  if (score >= 90) return "text-emerald-600";
  if (score >= 75) return "text-brand-600";
  if (score >= 60) return "text-amber-600";
  return "text-red-600";
}
