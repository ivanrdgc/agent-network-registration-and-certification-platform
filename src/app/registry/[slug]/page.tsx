import { notFound } from "next/navigation";
import Link from "next/link";
import {
  Github,
  ExternalLink,
  Cpu,
  Users,
  Calendar,
  GitCommitHorizontal,
  Activity,
  CheckCircle2,
  Gauge,
  Coins,
  Timer,
  Store,
} from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { getAgentDetail, getAgentLookup } from "@/db/queries";
import { Card, SectionTitle, Breadcrumb, StatTile, EmptyState } from "@/components/ui";
import { StatusBadge, CertBadge, Pill } from "@/components/badges";
import {
  CapabilityGroups,
  IoLists,
  RelationshipList,
  CheckChecklist,
} from "@/components/profile-parts";
import { RunsAreaChart, ChannelBars } from "@/components/charts";
import { CodeBlock } from "@/components/install-guide";
import {
  PublishButton,
  SubmitForReviewButton,
} from "@/components/action-buttons";
import {
  formatNumber,
  formatMs,
  formatUsd,
  pct,
  scoreColor,
  titleCase,
  CHANNEL_LABELS,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AgentProfilePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await getAgentDetail(slug);
  if (!detail) notFound();

  const {
    agent,
    versions,
    capabilities,
    relationships,
    certs,
    latestChecks,
    events,
    runStats,
    channels,
    runDaily,
    installs,
  } = detail;

  const relTargetIds = relationships
    .map((r) => r.toAgentId)
    .filter((x): x is string => Boolean(x));
  const lookup = await getAgentLookup(relTargetIds);

  const latestCert = certs[0] ?? null;
  const successRate = runStats.total > 0 ? runStats.success / runStats.total : 0;
  const channelData = channels
    .filter((c) => c.channel)
    .map((c) => ({ channel: CHANNEL_LABELS[c.channel!] ?? c.channel!, count: c.count }))
    .sort((a, b) => b.count - a.count);

  const isCertified = agent.lifecycleStatus === "certified";
  const canSubmit = ["registered", "changes_requested"].includes(agent.lifecycleStatus);

  const invokeHint = `Use the ${agent.name} subagent to ${(agent.summary ?? "handle the task")
    .replace(/\.$/, "")
    .toLowerCase()}`;

  return (
    <div className="space-y-6">
      <Breadcrumb items={[{ label: "Registry", href: "/registry" }, { label: agent.displayName ?? agent.name }]} />

      {/* Hero */}
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-brand-50 text-lg font-semibold uppercase text-brand-700">
              {(agent.displayName ?? agent.name).slice(0, 2)}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold text-ink">
                  {agent.displayName ?? agent.name}
                </h1>
                <StatusBadge status={agent.lifecycleStatus} />
                {agent.publishedToMarketplace && isCertified ? (
                  <Pill tone="accent">
                    <Store className="h-3 w-3" /> On marketplace
                  </Pill>
                ) : null}
              </div>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">{agent.summary}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                {agent.category ? (
                  <span className="inline-flex items-center gap-1">
                    <Pill tone="brand">{agent.category}</Pill>
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> {agent.ownerTeam ?? "Unassigned"}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3.5 w-3.5" />
                  <span className="font-mono">{agent.model ?? "—"}</span>
                </span>
                <span className="inline-flex items-center gap-1">
                  v{agent.currentVersion}
                </span>
                {agent.sourceFileUrl ? (
                  <a
                    href={agent.sourceFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                  >
                    <Github className="h-3.5 w-3.5" /> {agent.sourceRepo}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            {isCertified ? (
              <PublishButton slug={agent.slug} published={agent.publishedToMarketplace} />
            ) : null}
            {canSubmit ? <SubmitForReviewButton slug={agent.slug} /> : null}
            {agent.lifecycleStatus === "in_review" ? (
              <Link
                href={`/certification/${agent.slug}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
              >
                Open review
              </Link>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* LEFT column */}
        <div className="space-y-6 lg:col-span-2">
          {/* What it does / how it works */}
          <Card>
            <SectionTitle title="What it does" subtitle="Purpose & operating model" />
            <p className="text-sm leading-relaxed text-slate-700">
              {agent.longDescription ?? agent.summary}
            </p>
            {versions[0]?.body ? (
              <div className="mt-4">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  How it works — definition excerpt
                </div>
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-line bg-slate-50 px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-700">
                  {versions[0].body}
                </pre>
              </div>
            ) : null}
          </Card>

          {/* Capabilities */}
          <Card>
            <SectionTitle
              title="Capabilities"
              subtitle="Tools, skills, integrations & services this agent uses"
            />
            <CapabilityGroups capabilities={capabilities} />
          </Card>

          {/* Inputs / Outputs */}
          <Card>
            <SectionTitle title="Inputs & outputs" subtitle="Contract surface" />
            <IoLists capabilities={capabilities} />
          </Card>

          {/* Dependencies & connections */}
          <Card>
            <SectionTitle
              title="Dependencies & connections"
              subtitle="Agent-to-agent edges, tools, data sources, MCP & skills"
            />
            <RelationshipList relationships={relationships} agentSlugById={lookup} />
          </Card>

          {/* Certification */}
          <Card>
            <SectionTitle
              title="Certification"
              subtitle="Review status, score & checklist results"
              action={
                agent.lifecycleStatus === "in_review" ||
                agent.lifecycleStatus === "changes_requested" ? (
                  <Link
                    href={`/certification/${agent.slug}`}
                    className="text-xs text-brand-600 hover:underline"
                  >
                    Open review workspace
                  </Link>
                ) : null
              }
            />
            {latestCert ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4 rounded-lg border border-line bg-slate-50/60 px-4 py-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted">Status</div>
                    <div className="mt-1">
                      <CertBadge status={latestCert.status} />
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted">Score</div>
                    <div className={`mt-0.5 text-xl font-semibold tabular ${scoreColor(latestCert.score)}`}>
                      {latestCert.score ?? "—"}
                      <span className="text-xs text-muted">/100</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] uppercase tracking-wide text-muted">Reviewer</div>
                    <div className="mt-1 text-sm text-slate-700">
                      {latestCert.reviewerName}
                      <span className="text-muted"> · {latestCert.reviewerRole}</span>
                    </div>
                  </div>
                  {latestCert.decidedAt ? (
                    <div>
                      <div className="text-[11px] uppercase tracking-wide text-muted">Decided</div>
                      <div className="mt-1 text-sm text-slate-700">
                        {format(new Date(latestCert.decidedAt), "MMM d, yyyy")}
                      </div>
                    </div>
                  ) : null}
                </div>
                {latestCert.decisionSummary ? (
                  <p className="rounded-lg border-l-2 border-brand-300 bg-brand-50/40 px-3 py-2 text-sm text-slate-700">
                    {latestCert.decisionSummary}
                  </p>
                ) : null}
                {latestChecks.length > 0 ? (
                  <CheckChecklist checks={latestChecks} />
                ) : null}
              </div>
            ) : (
              <EmptyState
                title="Not yet submitted for certification"
                description="This agent has no certification record. Submit it for review to begin the QC workflow."
              />
            )}
          </Card>
        </div>

        {/* RIGHT column */}
        <div className="space-y-6">
          {/* Usage metrics */}
          <Card>
            <SectionTitle title="Usage metrics" subtitle="All-time run history" />
            <div className="grid grid-cols-2 gap-2.5">
              <StatTile label="Total runs" value={formatNumber(runStats.total)} />
              <StatTile
                label="Success rate"
                value={<span className={successRate >= 0.9 ? "text-emerald-600" : "text-amber-600"}>{pct(successRate)}</span>}
              />
              <StatTile label="p50 latency" value={formatMs(runStats.p50)} />
              <StatTile label="p95 latency" value={formatMs(runStats.p95)} />
              <StatTile
                label="Tokens"
                value={`${formatNumber(Number(runStats.tokensIn) + Number(runStats.tokensOut))}`}
                hint="in + out"
              />
              <StatTile label="Est. cost" value={formatUsd(Number(runStats.cost))} />
            </div>

            {runDaily.length > 1 ? (
              <div className="mt-4">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Runs (60d)
                </div>
                <RunsAreaChart data={runDaily} />
              </div>
            ) : null}

            {channelData.length > 0 ? (
              <div className="mt-3">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  By channel
                </div>
                <ChannelBars data={channelData} />
              </div>
            ) : null}
          </Card>

          {/* Install / usage guidance */}
          <Card>
            <SectionTitle
              title="Install & usage"
              subtitle={isCertified ? "Certified — ready to reuse" : "Reference (certify to enable reuse)"}
            />
            {isCertified ? (
              <div className="space-y-3">
                <CodeBlock
                  label="Add to your project"
                  code={`npx skills add ${agent.sourceRepo} --agent ${agent.name} -y`}
                />
                <CodeBlock label="Invoke" code={invokeHint} />
                {agent.publishedToMarketplace ? (
                  <Link
                    href={`/marketplace/${agent.slug}`}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline"
                  >
                    View marketplace listing <ExternalLink className="h-3 w-3" />
                  </Link>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted">
                Install guidance is published once this agent completes certification. It is
                currently <span className="font-medium">{titleCase(agent.lifecycleStatus)}</span>.
              </p>
            )}
          </Card>

          {/* Version history */}
          <Card>
            <SectionTitle title="Version history" subtitle={`${versions.length} versions`} />
            <ol className="relative space-y-3 border-l border-line pl-4">
              {versions.map((v) => (
                <li key={v.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500" />
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-medium text-ink">v{v.version}</span>
                    {v.isCurrent ? <Pill tone="brand">current</Pill> : null}
                  </div>
                  {v.changelog ? (
                    <p className="text-xs text-slate-600">{v.changelog}</p>
                  ) : null}
                  <p className="text-[11px] text-muted">
                    {v.createdAt
                      ? formatDistanceToNow(new Date(v.createdAt), { addSuffix: true })
                      : ""}
                    {v.sourceCommitSha ? (
                      <span className="ml-1.5 inline-flex items-center gap-1">
                        <GitCommitHorizontal className="h-3 w-3" />
                        {v.sourceCommitSha.slice(0, 7)}
                      </span>
                    ) : null}
                  </p>
                </li>
              ))}
            </ol>
          </Card>

          {/* Audit trail */}
          <Card>
            <SectionTitle title="Lifecycle history" subtitle="Audit trail" />
            <ol className="space-y-2.5">
              {events.map((e) => (
                <li key={e.id} className="flex gap-2.5">
                  <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                  <div>
                    <p className="text-xs text-slate-700">
                      {titleCase(e.eventType)}
                      {e.fromStatus && e.toStatus && e.fromStatus !== e.toStatus ? (
                        <span className="text-muted">
                          {" "}
                          · {titleCase(e.fromStatus)} → {titleCase(e.toStatus)}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-muted">
                      {e.actor}
                      {e.createdAt
                        ? ` · ${formatDistanceToNow(new Date(e.createdAt), { addSuffix: true })}`
                        : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          {installs.length > 0 ? (
            <Card>
              <SectionTitle title="Installations" subtitle={`${installs.length} across teams`} />
              <div className="flex flex-wrap gap-1.5">
                {installs.map((i) => (
                  <Pill key={i.id}>
                    {i.installerTeam} · {i.environment}
                  </Pill>
                ))}
              </div>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
