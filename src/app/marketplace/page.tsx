import Link from "next/link";
import { Store, ShieldCheck, ArrowRight, Download, Activity, Star } from "lucide-react";
import { getMarketplaceListings } from "@/db/queries";
import { SectionTitle, EmptyState, KpiCard } from "@/components/ui";
import { Pill } from "@/components/badges";
import { formatNumber, scoreColor, cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function MarketplacePage() {
  const listings = await getMarketplaceListings();

  const totalRuns = listings.reduce((s, l) => s + l.runs, 0);
  const totalInstalls = listings.reduce((s, l) => s + l.installs, 0);
  const avgScore =
    listings.length > 0
      ? Math.round(
          listings.reduce((s, l) => s + (l.score ?? 0), 0) / listings.length
        )
      : 0;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          label="Certified & published"
          value={formatNumber(listings.length)}
          accent="accent"
          icon={<Store className="h-4 w-4" />}
        />
        <KpiCard
          label="Total installs"
          value={formatNumber(totalInstalls)}
          icon={<Download className="h-4 w-4" />}
        />
        <KpiCard
          label="Runs (all-time)"
          value={formatNumber(totalRuns)}
          icon={<Activity className="h-4 w-4" />}
        />
        <KpiCard
          label="Avg cert score"
          value={<span className={scoreColor(avgScore)}>{avgScore}</span>}
          accent="brand"
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      <div>
        <SectionTitle
          title="Marketplace"
          subtitle="Only certified, published agents are listed — ready to install and reuse"
        />
        {listings.length === 0 ? (
          <EmptyState
            title="No agents published yet"
            description="Certify an agent and publish it to make it available here."
            icon={<Store className="h-8 w-8" />}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {listings.map((l) => (
              <Link
                key={l.id}
                href={`/marketplace/${l.slug}`}
                className="card group flex flex-col p-5 transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-sm font-semibold uppercase text-brand-700">
                      {(l.name ?? l.slug).slice(0, 2)}
                    </span>
                    <div>
                      <div className="font-semibold text-ink group-hover:text-brand-600">
                        {l.name}
                      </div>
                      <div className="text-[11px] text-muted">{l.category}</div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                    <ShieldCheck className="h-3 w-3" /> Certified
                  </span>
                </div>

                <p className="mt-3 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-600">
                  {l.summary}
                </p>

                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <div className="flex items-center gap-3 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Star className={cn("h-3.5 w-3.5", scoreColor(l.score))} />
                      <span className={cn("font-semibold", scoreColor(l.score))}>{l.score}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 tabular">
                      <Activity className="h-3.5 w-3.5" /> {formatNumber(l.runs)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular">
                      <Download className="h-3.5 w-3.5" /> {l.installs}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-600">
                    Install <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
