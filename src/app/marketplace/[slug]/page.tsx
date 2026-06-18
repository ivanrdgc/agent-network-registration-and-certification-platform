import { notFound } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  Github,
  ExternalLink,
  Cpu,
  Users,
  Activity,
  Download,
  Gauge,
  Timer,
} from "lucide-react";
import { format } from "date-fns";
import { getMarketplaceAgent, getAgentDetail, getAgentLookup } from "@/db/queries";
import { Card, SectionTitle, Breadcrumb, StatTile } from "@/components/ui";
import { Pill } from "@/components/badges";
import {
  CapabilityGroups,
  IoLists,
  RelationshipList,
} from "@/components/profile-parts";
import { CodeBlock } from "@/components/install-guide";
import { formatNumber, formatMs, pct, scoreColor } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MarketplaceListingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  // STRICT guard — only certified + published agents are viewable here.
  const guard = await getMarketplaceAgent(slug);
  if (!guard) notFound();

  const detail = await getAgentDetail(slug);
  if (!detail) notFound();

  const { agent, capabilities, relationships, certs, runStats, installs } = detail;
  const relTargetIds = relationships.map((r) => r.toAgentId).filter((x): x is string => Boolean(x));
  const lookup = await getAgentLookup(relTargetIds);
  const cert = certs.find((c) => c.status === "certified") ?? certs[0] ?? null;
  const successRate = runStats.total > 0 ? runStats.success / runStats.total : 0;

  const invokeHint = `Use the ${agent.name} subagent to ${(agent.summary ?? "handle the task")
    .replace(/\.$/, "")
    .toLowerCase()}`;

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Marketplace", href: "/marketplace" },
          { label: agent.displayName ?? agent.name },
        ]}
      />

      {/* Hero */}
      <div className="card overflow-hidden p-0">
        <div className="bg-gradient-to-br from-brand-600 to-brand-700 px-6 py-6 text-white">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/15 text-lg font-semibold uppercase backdrop-blur">
                {(agent.displayName ?? agent.name).slice(0, 2)}
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-semibold">{agent.displayName ?? agent.name}</h1>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium backdrop-blur">
                    <ShieldCheck className="h-3.5 w-3.5" /> Certified · {cert?.score ?? "—"}/100
                  </span>
                </div>
                <p className="mt-1.5 max-w-2xl text-sm text-white/85">{agent.summary}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/75">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> {agent.ownerTeam}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Cpu className="h-3.5 w-3.5" /> <span className="font-mono">{agent.model}</span>
                  </span>
                  <span>v{agent.currentVersion}</span>
                  <span>{agent.category}</span>
                  {agent.marketplacePublishedAt ? (
                    <span>
                      Published {format(new Date(agent.marketplacePublishedAt), "MMM d, yyyy")}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* quick stats strip */}
        <div className="grid grid-cols-2 divide-x divide-line border-t border-line sm:grid-cols-4">
          <MiniStat icon={<Activity className="h-4 w-4" />} label="Runs" value={formatNumber(runStats.total)} />
          <MiniStat
            icon={<Gauge className="h-4 w-4" />}
            label="Success"
            value={pct(successRate)}
          />
          <MiniStat icon={<Timer className="h-4 w-4" />} label="p95" value={formatMs(runStats.p95)} />
          <MiniStat icon={<Download className="h-4 w-4" />} label="Installs" value={formatNumber(installs.length)} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* main */}
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <SectionTitle title="What it does" subtitle="Overview" />
            <p className="text-sm leading-relaxed text-slate-700">
              {agent.longDescription ?? agent.summary}
            </p>
          </Card>

          <Card>
            <SectionTitle title="Capabilities" subtitle="What you get out of the box" />
            <CapabilityGroups capabilities={capabilities} />
          </Card>

          <Card>
            <SectionTitle title="Inputs & outputs" subtitle="Integration contract" />
            <IoLists capabilities={capabilities} />
          </Card>

          <Card>
            <SectionTitle
              title="Dependencies & connections"
              subtitle="What this agent relies on"
            />
            <RelationshipList relationships={relationships} agentSlugById={lookup} />
          </Card>
        </div>

        {/* reuse panel */}
        <div className="space-y-6">
          <Card>
            <SectionTitle title="Install" subtitle="Developer reuse workflow" />
            <div className="space-y-3">
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  1 · Add to your project
                </div>
                <CodeBlock
                  label="terminal"
                  code={`npx skills add ${agent.sourceRepo} --agent ${agent.name} -y`}
                />
              </div>
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  2 · Invoke
                </div>
                <CodeBlock label="prompt" code={invokeHint} />
              </div>
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  3 · Configure
                </div>
                <CodeBlock
                  label=".env.example"
                  code={configExample(capabilities.map((c) => c.name))}
                />
              </div>
              {agent.sourceFileUrl ? (
                <a
                  href={agent.sourceFileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-600 hover:underline"
                >
                  <Github className="h-3.5 w-3.5" /> View source definition
                  <ExternalLink className="h-3 w-3" />
                </a>
              ) : null}
            </div>
          </Card>

          <Card>
            <SectionTitle title="Certification" subtitle="Quality assurance" />
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3">
              <ShieldCheck className="h-8 w-8 text-emerald-600" />
              <div>
                <div className="text-sm font-semibold text-emerald-800">
                  Certified by {cert?.reviewerName ?? "Platform Review"}
                </div>
                <div className="text-xs text-emerald-700">
                  Score <span className="font-semibold">{cert?.score ?? "—"}/100</span>
                  {cert?.decidedAt
                    ? ` · ${format(new Date(cert.decidedAt), "MMM d, yyyy")}`
                    : ""}
                </div>
              </div>
            </div>
            {cert?.decisionSummary ? (
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                {cert.decisionSummary}
              </p>
            ) : null}
            <Link
              href={`/registry/${agent.slug}`}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline"
            >
              View full profile & checklist <ExternalLink className="h-3 w-3" />
            </Link>
          </Card>

          {installs.length > 0 ? (
            <Card>
              <SectionTitle title="Used by" subtitle={`${installs.length} installations`} />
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

function MiniStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted">
        <span className="text-slate-400">{icon}</span>
        {label}
      </div>
      <div className="mt-0.5 text-lg font-semibold tabular text-ink">{value}</div>
    </div>
  );
}

function configExample(capNames: string[]): string {
  const lines = ["AWS_REGION=us-east-1"];
  if (capNames.some((n) => /Bedrock/i.test(n))) lines.push("BEDROCK_MODEL_ID=...");
  if (capNames.some((n) => /DynamoDB/i.test(n))) lines.push("STATE_TABLE_NAME=...");
  if (capNames.some((n) => /Asana/i.test(n))) lines.push("ASANA_TOKEN=secretsmanager://...");
  if (capNames.some((n) => /OpenSearch/i.test(n))) lines.push("OPENSEARCH_ENDPOINT=...");
  if (capNames.some((n) => /S3/i.test(n))) lines.push("INPUT_S3_URI=s3://...");
  lines.push("# All secrets resolved via Secrets Manager at runtime");
  return lines.join("\n");
}
