import Link from "next/link";
import { ShieldCheck, ArrowRight, Inbox } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";
import { getCertificationQueue } from "@/db/queries";
import { Card, SectionTitle, EmptyState } from "@/components/ui";
import { StatusBadge, CertBadge, Pill } from "@/components/badges";
import { scoreColor } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function CertificationPage() {
  const { queue, decided } = await getCertificationQueue();

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      {/* Review queue */}
      <div className="lg:col-span-2">
        <SectionTitle
          title="Review queue"
          subtitle="Agents awaiting a certification decision"
        />
        {queue.length === 0 ? (
          <EmptyState
            title="Queue is clear"
            description="No agents are currently in review or awaiting changes."
            icon={<Inbox className="h-8 w-8" />}
          />
        ) : (
          <div className="space-y-2.5">
            {queue.map((a) => (
              <Link
                key={a.id}
                href={`/certification/${a.slug}`}
                className="card flex items-center justify-between gap-4 p-4 transition-shadow hover:shadow-md"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-sm font-semibold uppercase text-brand-700">
                    {(a.displayName ?? a.name).slice(0, 2)}
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-ink">{a.displayName ?? a.name}</span>
                      <StatusBadge status={a.lifecycleStatus} size="xs" />
                    </div>
                    <p className="mt-0.5 line-clamp-1 max-w-xl text-xs text-muted">
                      {a.summary}
                    </p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-muted">
                      {a.category ? <Pill tone="brand">{a.category}</Pill> : null}
                      <span>{a.ownerTeam}</span>
                      <span>· v{a.currentVersion}</span>
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-600">
                  Review <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Recently decided */}
      <div>
        <SectionTitle title="Recently decided" subtitle="Latest certification outcomes" />
        {decided.length === 0 ? (
          <EmptyState title="No decisions yet" />
        ) : (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {decided.map((d) => (
                <li key={d.id} className="px-4 py-3">
                  <Link href={`/certification/${d.slug}`} className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-ink hover:text-brand-600">
                        {d.name}
                      </span>
                      <CertBadge status={d.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                      <span>
                        {d.reviewerName}
                        {d.decidedAt
                          ? ` · ${format(new Date(d.decidedAt), "MMM d")}`
                          : ""}
                      </span>
                      {d.score != null ? (
                        <span className={`font-semibold tabular ${scoreColor(d.score)}`}>
                          {d.score}
                        </span>
                      ) : null}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
