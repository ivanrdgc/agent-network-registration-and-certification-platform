"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, ArrowUpRight, Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  scanSourceAction,
  promoteDiscoveredAction,
  ignoreDiscoveredAction,
  publishToMarketplaceAction,
  unpublishFromMarketplaceAction,
  submitForReviewAction,
} from "@/app/actions";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "accent";

const variantClasses: Record<Variant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700",
  accent: "bg-emerald-600 text-white hover:bg-emerald-700",
  secondary: "border border-line bg-white text-slate-700 hover:bg-slate-50",
  ghost: "text-slate-600 hover:bg-slate-100",
  danger: "border border-red-200 bg-white text-red-600 hover:bg-red-50",
};

function btnBase(variant: Variant, size: "sm" | "md") {
  return cn(
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-60",
    size === "sm" ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm",
    variantClasses[variant]
  );
}

export function ScanButton({ sourceId }: { sourceId: string }) {
  const [isPending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={isPending}
        className={btnBase("primary", "sm")}
        onClick={() =>
          start(async () => {
            const r = await scanSourceAction(sourceId);
            if (r.ok) {
              setMsg(`Scanned · ${r.matched} matched, ${r.inserted} new`);
            } else {
              setMsg("Scan failed");
            }
            setTimeout(() => setMsg(null), 4000);
          })
        }
      >
        {isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        {isPending ? "Scanning…" : "Scan repository"}
      </button>
      {msg ? <span className="text-[11px] text-muted">{msg}</span> : null}
    </div>
  );
}

export function PromoteButton({ discoveredId }: { discoveredId: string }) {
  const [isPending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={isPending}
      className={btnBase("primary", "sm")}
      onClick={() =>
        start(async () => {
          const r = await promoteDiscoveredAction(discoveredId);
          if (r.ok && r.slug) router.push(`/registry/${r.slug}`);
          else router.refresh();
        })
      }
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <ArrowUpRight className="h-3.5 w-3.5" />
      )}
      Promote
    </button>
  );
}

export function IgnoreButton({ discoveredId }: { discoveredId: string }) {
  const [isPending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={isPending}
      className={btnBase("ghost", "sm")}
      onClick={() =>
        start(async () => {
          await ignoreDiscoveredAction(discoveredId);
          router.refresh();
        })
      }
    >
      Ignore
    </button>
  );
}

export function PublishButton({
  slug,
  published,
}: {
  slug: string;
  published: boolean;
}) {
  const [isPending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={isPending}
      className={btnBase(published ? "secondary" : "accent", "md")}
      onClick={() =>
        start(async () => {
          if (published) await unpublishFromMarketplaceAction(slug);
          else await publishToMarketplaceAction(slug);
          router.refresh();
        })
      }
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : published ? (
        <X className="h-4 w-4" />
      ) : (
        <ArrowUpRight className="h-4 w-4" />
      )}
      {published ? "Unpublish from marketplace" : "Publish to marketplace"}
    </button>
  );
}

export function SubmitForReviewButton({ slug }: { slug: string }) {
  const [isPending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={isPending}
      className={btnBase("primary", "md")}
      onClick={() =>
        start(async () => {
          await submitForReviewAction(slug);
          router.refresh();
        })
      }
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Check className="h-4 w-4" />
      )}
      Submit for certification
    </button>
  );
}

export { btnBase };
