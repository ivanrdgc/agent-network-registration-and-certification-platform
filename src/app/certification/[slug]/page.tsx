import { notFound } from "next/navigation";
import Link from "next/link";
import { Github, ExternalLink, Cpu, Users, ShieldCheck } from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { getAgentDetail } from "@/db/queries";
import { Card, SectionTitle, Breadcrumb, EmptyState, StatTile } from "@/components/ui";
import { StatusBadge, CertBadge, Pill } from "@/components/badges";
import { CheckChecklist } from "@/components/profile-parts";
import { ReviewDecision } from "@/components/review-actions";
import { PublishButton } from "@/components/action-buttons";
import { scoreColor, titleCase } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function ReviewWorkspacePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const detail = await getAgentDetail(slug);
  if (!detail) notFound();

  const { agent, certs, latestChecks, events, capabilities } = detail;
  const latestCert = certs[0] ?? null;

  const checkSummary = latestChecks.reduce(
    (acc, c) => {
      acc[c.result] = (acc[c.result] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const isOpen = ["in_review", "changes_requested"].includes(agent.lifecycleStatus);
  const isCertified = agent.lifecycleStatus === "certified";

  return (
    <div className="space-y-6">
      <Breadcrumb
        items={[
          { label: "Certification", href: "/certification" },
          { label: agent.displayName ?? agent.name },
        ]}
      />

      {/* Header */}
      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-base font-semibold uppercase text-brand-700">
              {(agent.displayName ?? agent.name).slice(0, 2)}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold text-ink">
                  {agent.displayName ?? agent.name}
                </h1>
                <StatusBadge status={agent.lifecycleStatus} />
                {latestCert ? <CertBadge status={latestCert.status} /> : null}
              </div>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">{agent.summary}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                {agent.category ? <Pill tone="brand">{agent.category}</Pill> : null}
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5" /> {agent.ownerTeam}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Cpu className="h-3.5 w-3.5" /> <span className="font-mono">{agent.model}</span>
                </span>
                <span>v{agent.currentVersion}</span>
                {agent.sourceFileUrl ? (
                  <a
                    href={agent.sourceFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                  >
                    <Github className="h-3.5 w-3.5" /> source <ExternalLink className="h-3 w-3" />
                  </a>
                ) : null}
                <Link href={`/registry/${agent.slug}`} className="text-brand-600 hover:underline">
                  Full profile →
                </Link>
              </div>
            </div>
          </div>
          {isCertified ? (
            <PublishButton slug={agent.slug} published={agent.publishedToMarketplace} />
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Checklist */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <SectionTitle
              title="QC checklist"
              subtitle="Certification gates grouped by category"
              action={
                latestChecks.length > 0 ? (
                  <div className="flex items-center gap-2 text-[11px]">
                    {checkSummary.pass ? (
                      <span className="text-emerald-700">{checkSummary.pass} pass</span>
                    ) : null}
                    {checkSummary.partial ? (
                      <span className="text-amber-700">{checkSummary.partial} partial</span>
                    ) : null}
                    {checkSummary.fail ? (
                      <span className="text-red-700">{checkSummary.fail} fail</span>
                    ) : null}
                    {checkSummary.blocked ? (
                      <span className="text-rose-700">{checkSummary.blocked} blocked</span>
                    ) : null}
                  </div>
                ) : null
              }
            />
            {latestChecks.length > 0 ? (
              <CheckChecklist checks={latestChecks} />
            ) : (
              <EmptyState
                title="No checklist recorded"
                description="This agent has no certification submission yet."
              />
            )}
          </Card>
        </div>

        {/* Decision + history */}
        <div className="space-y-6">
          <Card>
            <SectionTitle
              title="Decision"
              subtitle={isOpen ? "Record a certification decision" : "This review is closed"}
            />
            {latestCert ? (
              <div className="mb-4 grid grid-cols-2 gap-2.5">
                <StatTile
                  label="Current score"
                  value={
                    <span className={scoreColor(latestCert.score)}>
                      {latestCert.score ?? "—"}
                    </span>
                  }
                />
                <StatTile label="Reviewer" value={<span className="text-sm">{latestCert.reviewerName}</span>} />
              </div>
            ) : null}

            {isOpen ? (
              <ReviewDecision slug={agent.slug} />
            ) : (
              <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-3 text-sm text-slate-600">
                {isCertified ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <ShieldCheck className="h-4 w-4" /> Certified
                    {agent.publishedToMarketplace ? " and published" : " — ready to publish"}.
                  </span>
                ) : (
                  <span>
                    Status is <span className="font-medium">{titleCase(agent.lifecycleStatus)}</span>.
                  </span>
                )}
                {latestCert?.decisionSummary ? (
                  <p className="mt-2 text-xs text-muted">{latestCert.decisionSummary}</p>
                ) : null}
              </div>
            )}
          </Card>

          {/* Certification history */}
          <Card>
            <SectionTitle title="Certification history" subtitle={`${certs.length} record(s)`} />
            {certs.length === 0 ? (
              <p className="text-xs text-muted">No certifications recorded.</p>
            ) : (
              <ul className="space-y-3">
                {certs.map((c) => (
                  <li key={c.id} className="rounded-lg border border-line px-3 py-2.5">
                    <div className="flex items-center justify-between">
                      <CertBadge status={c.status} />
                      {c.score != null ? (
                        <span className={`text-sm font-semibold tabular ${scoreColor(c.score)}`}>
                          {c.score}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-[11px] text-muted">
                      v{c.version} · {c.reviewerName}
                      {c.decidedAt
                        ? ` · decided ${format(new Date(c.decidedAt), "MMM d, yyyy")}`
                        : c.submittedAt
                          ? ` · submitted ${formatDistanceToNow(new Date(c.submittedAt), { addSuffix: true })}`
                          : ""}
                    </div>
                    {c.decisionSummary ? (
                      <p className="mt-1 text-[11px] text-slate-600">{c.decisionSummary}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Audit */}
          <Card>
            <SectionTitle title="Activity" subtitle="Lifecycle events" />
            <ol className="space-y-2">
              {events.slice(0, 8).map((e) => (
                <li key={e.id} className="text-xs text-slate-700">
                  <span className="font-medium">{titleCase(e.eventType)}</span>
                  <span className="text-muted">
                    {" "}
                    · {e.actor}
                    {e.createdAt
                      ? ` · ${formatDistanceToNow(new Date(e.createdAt), { addSuffix: true })}`
                      : ""}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
