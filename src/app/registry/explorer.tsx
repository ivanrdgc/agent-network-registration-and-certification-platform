"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, LayoutGrid, List, CheckCircle2 } from "lucide-react";
import type { RegistryRow } from "@/db/queries";
import { StatusBadge } from "@/components/badges";
import { EmptyState } from "@/components/ui";
import { LIFECYCLE_META, formatNumber, scoreColor, cn } from "@/lib/utils";

const LIFECYCLE_ORDER = [
  "discovered",
  "registered",
  "in_review",
  "changes_requested",
  "certified",
  "rejected",
  "deprecated",
  "suspended",
];

export function RegistryExplorer({ rows }: { rows: RegistryRow[] }) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [category, setCategory] = useState<string>("all");
  const [team, setTeam] = useState<string>("all");
  const [view, setView] = useState<"table" | "cards">("table");

  const categories = useMemo(
    () => Array.from(new Set(rows.map((r) => r.category).filter(Boolean))).sort() as string[],
    [rows]
  );
  const teams = useMemo(
    () => Array.from(new Set(rows.map((r) => r.ownerTeam).filter(Boolean))).sort() as string[],
    [rows]
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows
      .filter((r) => (status === "all" ? true : r.lifecycleStatus === status))
      .filter((r) => (category === "all" ? true : r.category === category))
      .filter((r) => (team === "all" ? true : r.ownerTeam === team))
      .filter((r) =>
        needle
          ? `${r.name} ${r.displayName} ${r.category} ${r.ownerTeam} ${r.model}`
              .toLowerCase()
              .includes(needle)
          : true
      );
  }, [rows, q, status, category, team]);

  return (
    <div className="space-y-4">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search agents by name, category, team, model…"
            className="w-full rounded-lg border border-line bg-white py-2 pl-9 pr-3 text-sm text-ink placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <Select value={status} onChange={setStatus} label="Status">
          <option value="all">All statuses</option>
          {LIFECYCLE_ORDER.map((s) => (
            <option key={s} value={s}>
              {LIFECYCLE_META[s]?.label ?? s}
            </option>
          ))}
        </Select>

        <Select value={category} onChange={setCategory} label="Category">
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>

        <Select value={team} onChange={setTeam} label="Team">
          <option value="all">All teams</option>
          {teams.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </Select>

        <div className="flex items-center overflow-hidden rounded-lg border border-line">
          <button
            onClick={() => setView("table")}
            className={cn(
              "px-2.5 py-2",
              view === "table" ? "bg-brand-50 text-brand-600" : "text-slate-400 hover:bg-slate-50"
            )}
            aria-label="Table view"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            onClick={() => setView("cards")}
            className={cn(
              "px-2.5 py-2",
              view === "cards" ? "bg-brand-50 text-brand-600" : "text-slate-400 hover:bg-slate-50"
            )}
            aria-label="Card view"
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs text-muted">
        <span>
          {filtered.length} of {rows.length} agents
        </span>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No agents match your filters"
          description="Try clearing the search or selecting a different status, category, or team."
        />
      ) : view === "table" ? (
        <div className="card overflow-hidden p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] uppercase tracking-wide text-muted">
                <th className="px-4 py-2.5 font-medium">Agent</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 font-medium">Owner</th>
                <th className="px-4 py-2.5 font-medium">Model</th>
                <th className="px-4 py-2.5 text-right font-medium">Runs</th>
                <th className="px-4 py-2.5 text-right font-medium">Cert</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr
                  key={r.id}
                  className="group border-b border-line/70 last:border-0 hover:bg-slate-50/50"
                >
                  <td className="px-4 py-3">
                    <Link href={`/registry/${r.slug}`} className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-xs font-semibold uppercase text-brand-700">
                        {(r.displayName ?? r.name ?? "?").slice(0, 2)}
                      </span>
                      <div className="leading-tight">
                        <div className="font-medium text-ink group-hover:text-brand-600">
                          {r.displayName ?? r.name}
                        </div>
                        <div className="text-[11px] text-muted">
                          {r.slug} · v{r.currentVersion}
                          {r.published ? " · published" : ""}
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.lifecycleStatus} size="xs" />
                  </td>
                  <td className="px-4 py-3 text-slate-600">{r.category ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{r.ownerTeam ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                      {r.model ?? "—"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right tabular text-slate-700">
                    {formatNumber(r.runs)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.certScore != null ? (
                      <span className={cn("font-semibold tabular", scoreColor(r.certScore))}>
                        {r.certScore}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => (
            <Link
              key={r.id}
              href={`/registry/${r.slug}`}
              className="card p-4 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-xs font-semibold uppercase text-brand-700">
                    {(r.displayName ?? r.name ?? "?").slice(0, 2)}
                  </span>
                  <div className="leading-tight">
                    <div className="flex items-center gap-1.5 font-medium text-ink">
                      {r.displayName ?? r.name}
                      {r.published ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      ) : null}
                    </div>
                    <div className="text-[11px] text-muted">{r.category ?? "—"}</div>
                  </div>
                </div>
                <StatusBadge status={r.lifecycleStatus} size="xs" />
              </div>
              <div className="mt-3 flex items-center justify-between text-[11px] text-muted">
                <span>{r.ownerTeam ?? "—"}</span>
                <span className="tabular">
                  {formatNumber(r.runs)} runs
                  {r.certScore != null ? (
                    <span className={cn("ml-2 font-semibold", scoreColor(r.certScore))}>
                      {r.certScore}
                    </span>
                  ) : null}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Select({
  value,
  onChange,
  label,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
    >
      {children}
    </select>
  );
}
