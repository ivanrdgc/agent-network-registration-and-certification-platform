import Link from "next/link";
import {
  Boxes,
  ShieldCheck,
  Clock4,
  Store,
  Activity,
  Gauge,
  ArrowRight,
} from "lucide-react";
import {
  getDashboardKpis,
  getLifecycleBreakdown,
  getRunsByDay,
  getCertificationOutcomes,
  getTopAgentsByRuns,
  getRecentEvents,
} from "@/db/queries";
import { KpiCard, Card, SectionTitle, DataBar } from "@/components/ui";
import { RunsAreaChart, LifecycleBarChart, DonutChart } from "@/components/charts";
import { StatusBadge } from "@/components/badges";
import {
  formatNumber,
  lifecycleMeta,
  CHECK_RESULT_META,
  scoreColor,
  cn,
} from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

export const dynamic = "force-dynamic";

const CERT_COLORS: Record<string, string> = {
  certified: "#10b981",
  in_review: "#f59e0b",
  changes_requested: "#f97316",
  rejected: "#ef4444",
};

export default async function DashboardPage() {
  const [kpis, lifecycle, runsByDay, certOutcomes, topAgents, events] =
    await Promise.all([
      getDashboardKpis(),
      getLifecycleBreakdown(),
      getRunsByDay(30),
      getCertificationOutcomes(),
      getTopAgentsByRuns(6),
      getRecentEvents(10),
    ]);

  const lifecycleData = lifecycle
    .map((l) => ({
      label: lifecycleMeta(l.status).label,
      count: l.count,
      color: dotToHex(lifecycleMeta(l.status).dot),
    }))
    .sort((a, b) => b.count - a.count);

  const certData = certOutcomes
    .map((c) => ({
      label: c.status.replace(/_/g, " "),
      count: c.count,
      color: CERT_COLORS[c.status] ?? "#94a3b8",
    }))
    .sort((a, b) => b.count - a.count);

  const maxRuns = Math.max(1, ...topAgents.map((a) => a.runs));

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          label="Total agents"
          value={formatNumber(kpis.total)}
          sub={`${kpis.discoveredNew} awaiting promotion`}
          icon={<Boxes className="h-4 w-4" />}
        />
        <KpiCard
          label="Certified"
          value={formatNumber(kpis.certified)}
          sub={`${kpis.published} on marketplace`}
          accent="accent"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
        <KpiCard
          label="In review"
          value={formatNumber(kpis.inReview)}
          sub="queue + changes requested"
          accent="warning"
          icon={<Clock4 className="h-4 w-4" />}
        />
        <KpiCard
          label="Published"
          value={formatNumber(kpis.published)}
          sub="certified & live"
          accent="brand"
          icon={<Store className="h-4 w-4" />}
        />
        <KpiCard
          label="Runs (30d)"
          value={formatNumber(kpis.runs30)}
          sub="across the network"
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          label="Avg cert score"
          value={<span className={scoreColor(kpis.avgScore)}>{kpis.avgScore}</span>}
          sub="certified agents"
          icon={<Gauge className="h-4 w-4" />}
        />
      </div>

      {/* charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <SectionTitle
            title="Network activity"
            subtitle="Agent runs over the last 30 days"
          />
          <RunsAreaChart data={runsByDay} />
        </Card>
        <Card>
          <SectionTitle title="Lifecycle status" subtitle="Inventory by stage" />
          <DonutChart data={lifecycleData} />
          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5">
            {lifecycleData.map((d) => (
              <div key={d.label} className="flex items-center gap-1.5 text-[11px]">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ background: d.color }}
                />
                <span className="text-slate-600">{d.label}</span>
                <span className="ml-auto font-medium tabular text-ink">{d.count}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <SectionTitle
            title="Certification outcomes"
            subtitle="Reviews by current status"
          />
          <LifecycleBarChart data={certData} />
        </Card>

        <Card>
          <SectionTitle
            title="Top agents by runs"
            subtitle="Most-invoked across the network"
            action={
              <Link href="/registry" className="text-xs text-brand-600 hover:underline">
                View all
              </Link>
            }
          />
          <div className="space-y-3">
            {topAgents.map((a) => (
              <Link
                key={a.slug}
                href={`/registry/${a.slug}`}
                className="block"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-ink">{a.name}</span>
                  <span className="tabular text-muted">{formatNumber(a.runs)}</span>
                </div>
                <div className="mt-1">
                  <DataBar value={a.runs} max={maxRuns} />
                </div>
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <SectionTitle
            title="Recent activity"
            subtitle="Lifecycle audit trail"
          />
          <div className="space-y-3">
            {events.map((e) => (
              <div key={e.id} className="flex gap-2.5">
                <span
                  className={cn(
                    "mt-1 h-2 w-2 shrink-0 rounded-full",
                    eventDot(e.toStatus ?? e.eventType)
                  )}
                />
                <div className="min-w-0">
                  <p className="text-xs leading-snug text-slate-700">
                    <Link
                      href={`/registry/${e.slug}`}
                      className="font-medium text-ink hover:text-brand-600"
                    >
                      {e.agentName}
                    </Link>{" "}
                    {eventVerb(e.eventType)}
                    {e.actor ? (
                      <span className="text-muted"> · {e.actor}</span>
                    ) : null}
                  </p>
                  <p className="text-[11px] text-muted">
                    {e.createdAt
                      ? formatDistanceToNow(new Date(e.createdAt), { addSuffix: true })
                      : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function dotToHex(dot: string): string {
  const map: Record<string, string> = {
    "bg-slate-400": "#94a3b8",
    "bg-blue-500": "#3b82f6",
    "bg-amber-500": "#f59e0b",
    "bg-orange-500": "#f97316",
    "bg-emerald-500": "#10b981",
    "bg-red-500": "#ef4444",
    "bg-zinc-400": "#a1a1aa",
    "bg-rose-500": "#f43f5e",
  };
  return map[dot] ?? "#94a3b8";
}

function eventDot(status: string): string {
  return (
    CHECK_RESULT_META[status]?.dot ??
    lifecycleMeta(status).dot ??
    "bg-slate-400"
  );
}

function eventVerb(eventType: string): string {
  const map: Record<string, string> = {
    registered: "was registered",
    submitted_for_review: "was submitted for review",
    decision_certified: "was certified",
    decision_changes_requested: "had changes requested",
    decision_rejected: "was rejected",
    published: "was published to the marketplace",
    unpublished: "was removed from the marketplace",
    deprecated: "was deprecated",
    suspended: "was suspended",
  };
  return map[eventType] ?? eventType.replace(/_/g, " ");
}
