import "server-only";
import { sql, eq, desc, and, inArray, gte } from "drizzle-orm";
import { db } from "./client";
import {
  agents,
  agentRuns,
  agentEvents,
  agentVersions,
  agentCapabilities,
  agentRelationships,
  certifications,
  certificationChecks,
  marketplaceInstalls,
  sources,
  discoveredAgents,
} from "./schema";

/* --------------------------------- dashboard -------------------------------- */

export async function getDashboardKpis() {
  const [counts] = await db
    .select({
      total: sql<number>`count(*)::int`,
      certified: sql<number>`count(*) filter (where ${agents.lifecycleStatus} = 'certified')::int`,
      inReview: sql<number>`count(*) filter (where ${agents.lifecycleStatus} in ('in_review','changes_requested'))::int`,
      published: sql<number>`count(*) filter (where ${agents.publishedToMarketplace} = true and ${agents.lifecycleStatus} = 'certified')::int`,
      registered: sql<number>`count(*) filter (where ${agents.lifecycleStatus} = 'registered')::int`,
    })
    .from(agents);

  const [runs30] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(agentRuns)
    .where(gte(agentRuns.startedAt, sql`now() - interval '30 days'`));

  const [avgScore] = await db
    .select({ avg: sql<number>`coalesce(round(avg(${certifications.score})),0)::int` })
    .from(certifications)
    .where(eq(certifications.status, "certified"));

  const [discovered] = await db
    .select({ c: sql<number>`count(*) filter (where ${discoveredAgents.status} = 'new')::int` })
    .from(discoveredAgents);

  return {
    total: counts.total,
    certified: counts.certified,
    inReview: counts.inReview,
    published: counts.published,
    registered: counts.registered,
    runs30: runs30.c,
    avgScore: avgScore.avg,
    discoveredNew: discovered.c,
  };
}

export async function getLifecycleBreakdown() {
  const rows = await db
    .select({
      status: agents.lifecycleStatus,
      count: sql<number>`count(*)::int`,
    })
    .from(agents)
    .groupBy(agents.lifecycleStatus);
  return rows;
}

export async function getRunsByDay(days = 30) {
  const rows = await db
    .select({
      day: sql<string>`to_char(date_trunc('day', ${agentRuns.startedAt}), 'YYYY-MM-DD')`,
      total: sql<number>`count(*)::int`,
      success: sql<number>`count(*) filter (where ${agentRuns.status} = 'success')::int`,
      error: sql<number>`count(*) filter (where ${agentRuns.status} in ('error','timeout'))::int`,
    })
    .from(agentRuns)
    .where(gte(agentRuns.startedAt, sql`now() - (${days} || ' days')::interval`))
    .groupBy(sql`date_trunc('day', ${agentRuns.startedAt})`)
    .orderBy(sql`date_trunc('day', ${agentRuns.startedAt})`);
  return rows;
}

export async function getCertificationOutcomes() {
  const rows = await db
    .select({
      status: certifications.status,
      count: sql<number>`count(*)::int`,
    })
    .from(certifications)
    .groupBy(certifications.status);
  return rows;
}

export async function getTopAgentsByRuns(limit = 6) {
  const rows = await db
    .select({
      slug: agents.slug,
      name: agents.displayName,
      status: agents.lifecycleStatus,
      category: agents.category,
      runs: sql<number>`count(${agentRuns.id})::int`,
    })
    .from(agents)
    .leftJoin(agentRuns, eq(agentRuns.agentId, agents.id))
    .groupBy(agents.id)
    .orderBy(desc(sql`count(${agentRuns.id})`))
    .limit(limit);
  return rows;
}

export async function getRecentEvents(limit = 12) {
  const rows = await db
    .select({
      id: agentEvents.id,
      eventType: agentEvents.eventType,
      fromStatus: agentEvents.fromStatus,
      toStatus: agentEvents.toStatus,
      actor: agentEvents.actor,
      note: agentEvents.note,
      createdAt: agentEvents.createdAt,
      slug: agents.slug,
      agentName: agents.displayName,
    })
    .from(agentEvents)
    .innerJoin(agents, eq(agents.id, agentEvents.agentId))
    .orderBy(desc(agentEvents.createdAt))
    .limit(limit);
  return rows;
}

/* ---------------------------------- registry -------------------------------- */

export interface RegistryRow {
  id: string;
  slug: string;
  name: string | null;
  displayName: string | null;
  category: string | null;
  ownerTeam: string | null;
  model: string | null;
  lifecycleStatus: string;
  published: boolean;
  currentVersion: string;
  runs: number;
  certScore: number | null;
  certStatus: string | null;
}

export async function getRegistry(): Promise<RegistryRow[]> {
  // runs per agent
  const runCounts = db
    .select({
      agentId: agentRuns.agentId,
      runs: sql<number>`count(*)::int`.as("runs"),
    })
    .from(agentRuns)
    .groupBy(agentRuns.agentId)
    .as("run_counts");

  // latest certification per agent
  const latestCert = db
    .select({
      agentId: certifications.agentId,
      score: sql<number>`max(${certifications.score})`.as("score"),
      status: sql<string>`(array_agg(${certifications.status} order by ${certifications.submittedAt} desc))[1]`.as(
        "cert_status"
      ),
    })
    .from(certifications)
    .groupBy(certifications.agentId)
    .as("latest_cert");

  const rows = await db
    .select({
      id: agents.id,
      slug: agents.slug,
      name: agents.name,
      displayName: agents.displayName,
      category: agents.category,
      ownerTeam: agents.ownerTeam,
      model: agents.model,
      lifecycleStatus: agents.lifecycleStatus,
      published: agents.publishedToMarketplace,
      currentVersion: agents.currentVersion,
      runs: sql<number>`coalesce(${runCounts.runs}, 0)::int`,
      certScore: sql<number | null>`${latestCert.score}`,
      certStatus: sql<string | null>`${latestCert.status}`,
    })
    .from(agents)
    .leftJoin(runCounts, eq(runCounts.agentId, agents.id))
    .leftJoin(latestCert, eq(latestCert.agentId, agents.id))
    .orderBy(agents.name);
  return rows;
}

/* ------------------------------- agent profile ------------------------------ */

export async function getAgentBySlug(slug: string) {
  const rows = await db.select().from(agents).where(eq(agents.slug, slug)).limit(1);
  return rows[0] ?? null;
}

export async function getAgentDetail(slug: string) {
  const agent = await getAgentBySlug(slug);
  if (!agent) return null;

  const [versions, capabilities, relationships, certs, events, runStats, channelRows, runDaily] =
    await Promise.all([
      db
        .select()
        .from(agentVersions)
        .where(eq(agentVersions.agentId, agent.id))
        .orderBy(desc(agentVersions.createdAt)),
      db
        .select()
        .from(agentCapabilities)
        .where(eq(agentCapabilities.agentId, agent.id)),
      db
        .select()
        .from(agentRelationships)
        .where(eq(agentRelationships.fromAgentId, agent.id)),
      db
        .select()
        .from(certifications)
        .where(eq(certifications.agentId, agent.id))
        .orderBy(desc(certifications.submittedAt)),
      db
        .select()
        .from(agentEvents)
        .where(eq(agentEvents.agentId, agent.id))
        .orderBy(desc(agentEvents.createdAt)),
      db
        .select({
          total: sql<number>`count(*)::int`,
          success: sql<number>`count(*) filter (where ${agentRuns.status} = 'success')::int`,
          p50: sql<number>`coalesce(percentile_cont(0.5) within group (order by ${agentRuns.durationMs}),0)::int`,
          p95: sql<number>`coalesce(percentile_cont(0.95) within group (order by ${agentRuns.durationMs}),0)::int`,
          tokensIn: sql<number>`coalesce(sum(${agentRuns.tokensIn}),0)::bigint`,
          tokensOut: sql<number>`coalesce(sum(${agentRuns.tokensOut}),0)::bigint`,
          cost: sql<number>`coalesce(sum(${agentRuns.costUsd}),0)::float`,
        })
        .from(agentRuns)
        .where(eq(agentRuns.agentId, agent.id)),
      db
        .select({
          channel: agentRuns.channel,
          count: sql<number>`count(*)::int`,
        })
        .from(agentRuns)
        .where(eq(agentRuns.agentId, agent.id))
        .groupBy(agentRuns.channel),
      db
        .select({
          day: sql<string>`to_char(date_trunc('day', ${agentRuns.startedAt}), 'YYYY-MM-DD')`,
          total: sql<number>`count(*)::int`,
        })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.agentId, agent.id),
            gte(agentRuns.startedAt, sql`now() - interval '60 days'`)
          )
        )
        .groupBy(sql`date_trunc('day', ${agentRuns.startedAt})`)
        .orderBy(sql`date_trunc('day', ${agentRuns.startedAt})`),
    ]);

  // Checks for the latest certification.
  let latestChecks: Array<typeof certificationChecks.$inferSelect> = [];
  if (certs.length > 0) {
    latestChecks = await db
      .select()
      .from(certificationChecks)
      .where(eq(certificationChecks.certificationId, certs[0].id));
  }

  const installs = await db
    .select()
    .from(marketplaceInstalls)
    .where(eq(marketplaceInstalls.agentId, agent.id));

  return {
    agent,
    versions,
    capabilities,
    relationships,
    certs,
    latestChecks,
    events,
    runStats: runStats[0],
    channels: channelRows,
    runDaily,
    installs,
  };
}

/* -------------------------------- certification ----------------------------- */

export async function getCertificationQueue() {
  const queue = await db
    .select()
    .from(agents)
    .where(inArray(agents.lifecycleStatus, ["in_review", "changes_requested"]))
    .orderBy(agents.updatedAt);

  // recently decided
  const decided = await db
    .select({
      id: certifications.id,
      agentId: certifications.agentId,
      slug: agents.slug,
      name: agents.displayName,
      status: certifications.status,
      score: certifications.score,
      reviewerName: certifications.reviewerName,
      decidedAt: certifications.decidedAt,
      category: agents.category,
    })
    .from(certifications)
    .innerJoin(agents, eq(agents.id, certifications.agentId))
    .where(inArray(certifications.status, ["certified", "rejected", "changes_requested"]))
    .orderBy(desc(certifications.decidedAt))
    .limit(8);

  return { queue, decided };
}

/* --------------------------------- discovery -------------------------------- */

export async function getSources() {
  const rows = await db.select().from(sources).orderBy(desc(sources.enabled), sources.label);
  return rows;
}

export async function getDiscoveredAgents() {
  const rows = await db
    .select({
      id: discoveredAgents.id,
      rawName: discoveredAgents.rawName,
      rawDescription: discoveredAgents.rawDescription,
      rawModel: discoveredAgents.rawModel,
      repoFullName: discoveredAgents.repoFullName,
      filePath: discoveredAgents.filePath,
      fileUrl: discoveredAgents.fileUrl,
      status: discoveredAgents.status,
      discoveredAt: discoveredAgents.discoveredAt,
      promotedAgentId: discoveredAgents.promotedAgentId,
      promotedSlug: agents.slug,
    })
    .from(discoveredAgents)
    .leftJoin(agents, eq(agents.id, discoveredAgents.promotedAgentId))
    .orderBy(
      sql`case when ${discoveredAgents.status} = 'new' then 0 when ${discoveredAgents.status} = 'promoted' then 1 else 2 end`,
      discoveredAgents.rawName
    );
  return rows;
}

/* --------------------------------- marketplace ------------------------------ */

export async function getMarketplaceListings() {
  const runCounts = db
    .select({
      agentId: agentRuns.agentId,
      runs: sql<number>`count(*)::int`.as("runs"),
    })
    .from(agentRuns)
    .groupBy(agentRuns.agentId)
    .as("run_counts");

  const certScores = db
    .select({
      agentId: certifications.agentId,
      score: sql<number>`max(${certifications.score})`.as("score"),
    })
    .from(certifications)
    .where(eq(certifications.status, "certified"))
    .groupBy(certifications.agentId)
    .as("cert_scores");

  const installCounts = db
    .select({
      agentId: marketplaceInstalls.agentId,
      installs: sql<number>`count(*)::int`.as("installs"),
    })
    .from(marketplaceInstalls)
    .groupBy(marketplaceInstalls.agentId)
    .as("install_counts");

  const rows = await db
    .select({
      id: agents.id,
      slug: agents.slug,
      name: agents.displayName,
      summary: agents.summary,
      category: agents.category,
      ownerTeam: agents.ownerTeam,
      model: agents.model,
      version: agents.currentVersion,
      publishedAt: agents.marketplacePublishedAt,
      runs: sql<number>`coalesce(${runCounts.runs},0)::int`,
      score: sql<number | null>`${certScores.score}`,
      installs: sql<number>`coalesce(${installCounts.installs},0)::int`,
    })
    .from(agents)
    // ENFORCE: only certified + published agents are ever listable.
    .where(
      and(
        eq(agents.lifecycleStatus, "certified"),
        eq(agents.publishedToMarketplace, true)
      )
    )
    .leftJoin(runCounts, eq(runCounts.agentId, agents.id))
    .leftJoin(certScores, eq(certScores.agentId, agents.id))
    .leftJoin(installCounts, eq(installCounts.agentId, agents.id))
    .orderBy(desc(sql`coalesce(${runCounts.runs},0)`));
  return rows;
}

/** Resolve a set of agent ids to slug/name (for relationship targets). */
export async function getAgentLookup(ids: string[]) {
  const map = new Map<string, { slug: string; name: string }>();
  if (ids.length === 0) return map;
  const rows = await db
    .select({ id: agents.id, slug: agents.slug, name: agents.displayName })
    .from(agents)
    .where(inArray(agents.id, ids));
  for (const r of rows) map.set(r.id, { slug: r.slug, name: r.name ?? r.slug });
  return map;
}

/** Strict guard used by the marketplace listing page. */
export async function getMarketplaceAgent(slug: string) {
  const rows = await db
    .select()
    .from(agents)
    .where(
      and(
        eq(agents.slug, slug),
        eq(agents.lifecycleStatus, "certified"),
        eq(agents.publishedToMarketplace, true)
      )
    )
    .limit(1);
  return rows[0] ?? null;
}
