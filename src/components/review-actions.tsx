"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, RotateCcw, Ban } from "lucide-react";
import { certifyAction, requestChangesAction, rejectAction } from "@/app/actions";
import { cn } from "@/lib/utils";

export function ReviewDecision({ slug }: { slug: string }) {
  const [note, setNote] = useState("");
  const [isPending, start] = useTransition();
  const [active, setActive] = useState<string | null>(null);
  const router = useRouter();

  function submit(
    action: (fd: FormData) => Promise<{ ok: boolean }>,
    key: string
  ) {
    const fd = new FormData();
    fd.set("slug", slug);
    fd.set("note", note);
    setActive(key);
    start(async () => {
      await action(fd);
      setActive(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-3">
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Decision summary / reviewer notes (optional)…"
        rows={3}
        className="w-full resize-none rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={isPending}
          onClick={() => submit(certifyAction, "certify")}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
          )}
        >
          {isPending && active === "certify" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          Certify
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => submit(requestChangesAction, "changes")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-700 transition-colors hover:bg-amber-100 disabled:opacity-60"
        >
          {isPending && active === "changes" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RotateCcw className="h-4 w-4" />
          )}
          Request changes
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => submit(rejectAction, "reject")}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 disabled:opacity-60"
        >
          {isPending && active === "reject" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Ban className="h-4 w-4" />
          )}
          Reject
        </button>
      </div>
    </div>
  );
}
