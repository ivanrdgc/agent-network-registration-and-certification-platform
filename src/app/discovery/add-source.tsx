"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus } from "lucide-react";
import { addSourceAction } from "@/app/actions";

export function AddSourceForm() {
  const [isPending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  return (
    <form
      action={(fd) =>
        start(async () => {
          setError(null);
          const r = await addSourceAction(fd);
          if (!r.ok) setError(r.error ?? "Failed to add source.");
          else {
            (document.getElementById("add-source-form") as HTMLFormElement)?.reset();
            router.refresh();
          }
        })
      }
      id="add-source-form"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <Field name="owner" label="Owner" placeholder="soofi-xyz" required />
      <Field name="repo" label="Repository" placeholder="agent-kit" required />
      <Field name="branch" label="Branch" placeholder="main" />
      <Field name="label" label="Label" placeholder="Display name" />
      <div className="sm:col-span-2 lg:col-span-3">
        <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted">
          Path globs (comma-separated)
        </label>
        <input
          name="pathGlobs"
          placeholder="agents/*.md, .claude/agents/*.md, **/*.agent.md"
          className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
      </div>
      <div className="flex items-end">
        <button
          type="submit"
          disabled={isPending}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Add source
        </button>
      </div>
      {error ? (
        <p className="sm:col-span-2 lg:col-span-4 text-xs text-red-600">{error}</p>
      ) : null}
    </form>
  );
}

function Field({
  name,
  label,
  placeholder,
  required,
}: {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted">
        {label}
        {required ? <span className="text-red-400"> *</span> : null}
      </label>
      <input
        name={name}
        placeholder={placeholder}
        required={required}
        className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
    </div>
  );
}
