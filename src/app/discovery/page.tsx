import {
  Github,
  ExternalLink,
  FolderGit2,
  CircleDot,
  CheckCircle2,
  MinusCircle,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { getSources, getDiscoveredAgents } from "@/db/queries";
import { Card, SectionTitle, EmptyState } from "@/components/ui";
import { Pill } from "@/components/badges";
import { ScanButton, PromoteButton, IgnoreButton } from "@/components/action-buttons";
import { AddSourceForm } from "./add-source";
import { formatNumber, cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

const DISC_STATUS: Record<string, { label: string; classes: string; icon: React.ComponentType<{ className?: string }> }> = {
  new: { label: "New", classes: "text-brand-700 bg-brand-50 border-brand-100", icon: CircleDot },
  promoted: { label: "Promoted", classes: "text-emerald-700 bg-emerald-50 border-emerald-200", icon: CheckCircle2 },
  ignored: { label: "Ignored", classes: "text-slate-500 bg-slate-50 border-slate-200", icon: MinusCircle },
};

export default async function DiscoveryPage() {
  const [sources, discovered] = await Promise.all([
    getSources(),
    getDiscoveredAgents(),
  ]);

  const counts = {
    new: discovered.filter((d) => d.status === "new").length,
    promoted: discovered.filter((d) => d.status === "promoted").length,
    ignored: discovered.filter((d) => d.status === "ignored").length,
  };

  return (
    <div className="space-y-6">
      {/* Sources */}
      <div>
        <SectionTitle
          title="Discovery sources"
          subtitle="GitHub repositories scanned for agent definition files"
        />
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {sources.map((s) => (
            <div key={s.id} className="card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                    <FolderGit2 className="h-4.5 w-4.5" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <a
                        href={`https://github.com/${s.owner}/${s.repo}`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-ink hover:text-brand-600"
                      >
                        {s.owner}/{s.repo}
                      </a>
                      {s.enabled ? (
                        <Pill tone="accent">enabled</Pill>
                      ) : (
                        <Pill tone="muted">disabled</Pill>
                      )}
                    </div>
                    <p className="text-xs text-muted">{s.label}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {s.pathGlobs.map((g) => (
                        <code
                          key={g}
                          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-600"
                        >
                          {g}
                        </code>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-semibold tabular text-ink">
                    {formatNumber(s.discoveredCount)}
                  </div>
                  <div className="text-[11px] text-muted">discovered</div>
                </div>
              </div>

              {s.notes ? <p className="mt-2 text-[11px] text-muted">{s.notes}</p> : null}

              <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
                <span className="text-[11px] text-muted">
                  {s.lastScannedAt
                    ? `Last scanned ${formatDistanceToNow(new Date(s.lastScannedAt), { addSuffix: true })}`
                    : "Never scanned"}
                </span>
                {s.enabled ? (
                  <ScanButton sourceId={s.id} />
                ) : (
                  <span className="text-[11px] text-muted">Awaiting access</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add source */}
      <Card>
        <SectionTitle
          title="Add a GitHub source"
          subtitle="Register a new repository to scan for agents"
        />
        <AddSourceForm />
      </Card>

      {/* Discovered agents */}
      <div>
        <SectionTitle
          title="Discovered agents"
          subtitle={`${counts.new} new · ${counts.promoted} promoted · ${counts.ignored} ignored`}
        />
        {discovered.length === 0 ? (
          <EmptyState
            title="No agents discovered yet"
            description="Scan a source above to pull agent definition files from GitHub."
            icon={<Github className="h-8 w-8" />}
          />
        ) : (
          <div className="card overflow-hidden p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-slate-50/60 text-left text-[11px] uppercase tracking-wide text-muted">
                  <th className="px-4 py-2.5 font-medium">Agent</th>
                  <th className="px-4 py-2.5 font-medium">Description</th>
                  <th className="px-4 py-2.5 font-medium">Source</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {discovered.map((d) => {
                  const st = DISC_STATUS[d.status] ?? DISC_STATUS.new;
                  const Icon = st.icon;
                  return (
                    <tr
                      key={d.id}
                      className="border-b border-line/70 last:border-0 hover:bg-slate-50/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{d.rawName ?? "—"}</div>
                        <div className="text-[11px] text-muted">
                          {d.rawModel ? (
                            <span className="font-mono">{d.rawModel}</span>
                          ) : (
                            "no model"
                          )}
                        </div>
                      </td>
                      <td className="max-w-md px-4 py-3">
                        <p className="line-clamp-2 text-xs text-slate-600">
                          {d.rawDescription ?? "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={d.fileUrl ?? "#"}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-brand-600"
                        >
                          <span className="font-mono text-[11px]">{d.filePath}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <div className="text-[11px] text-muted">{d.repoFullName}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                            st.classes
                          )}
                        >
                          <Icon className="h-3 w-3" />
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {d.status === "new" ? (
                            <>
                              <PromoteButton discoveredId={d.id} />
                              <IgnoreButton discoveredId={d.id} />
                            </>
                          ) : d.status === "promoted" && d.promotedSlug ? (
                            <Link
                              href={`/registry/${d.promotedSlug}`}
                              className="text-xs font-medium text-brand-600 hover:underline"
                            >
                              View in registry
                            </Link>
                          ) : (
                            <span className="text-[11px] text-muted">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
