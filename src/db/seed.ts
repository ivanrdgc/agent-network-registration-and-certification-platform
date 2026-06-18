import { sql } from "drizzle-orm";
import { db } from "./client";
import {
  sources,
  discoveredAgents,
  agents,
  agentVersions,
  agentCapabilities,
  agentRelationships,
  certifications,
  certificationChecks,
  agentEvents,
  agentRuns,
  marketplaceInstalls,
} from "./schema";
import { scanSource } from "./discover";
import { inferCategory, extractCapabilities } from "@/lib/extract";
import { QC_CHECKLIST } from "@/lib/qc";

/* ----------------------------- deterministic RNG ---------------------------- */

// Mulberry32 — fast deterministic PRNG seeded by an integer.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const rng = mulberry32(0xa6e7c001);
function rand() {
  return rng();
}

// Tracks how many certified agents we've processed (to leave the first unpublished).
let certifiedSeen = 0;
function randInt(min: number, max: number) {
  return Math.floor(rand() * (max - min + 1)) + min;
}
function pick<T>(arr: T[]): T {
  return arr[Math.floor(rand() * arr.length)];
}
function weightedPick<T>(pairs: Array<[T, number]>): T {
  const total = pairs.reduce((s, p) => s + p[1], 0);
  let r = rand() * total;
  for (const [v, w] of pairs) {
    if ((r -= w) <= 0) return v;
  }
  return pairs[pairs.length - 1][0];
}

/* --------------------------------- helpers --------------------------------- */

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

function titleizeName(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/* ------------------------------ lifecycle plan ------------------------------ */
// Ordered list of lifecycle states we want represented across promoted agents.
// We deliberately leave several discovered agents un-promoted.
const LIFECYCLE_PLAN: string[] = [
  "certified",
  "certified",
  "certified",
  "certified",
  "certified",
  "certified",
  "in_review",
  "in_review",
  "in_review",
  "changes_requested",
  "changes_requested",
  "registered",
  "registered",
  "registered",
  "registered",
  "deprecated",
  "deprecated",
  "suspended",
  "rejected",
];

const OWNER_TEAMS = [
  "Platform Engineering",
  "Communications",
  "Data & Ingestion",
  "Growth",
  "Frontend Guild",
  "ML Systems",
  "Marketplace",
];

const REVIEWERS: Array<[string, string]> = [
  ["Priya Raman", "Staff Platform Engineer"],
  ["Marcus Lee", "Agent Reliability Lead"],
  ["Dana Whitfield", "Principal Architect"],
  ["Tomás Alvarez", "Security Reviewer"],
  ["Iris Chen", "Quality Engineering"],
];

const CHANNELS: Array<[string, number]> = [
  ["asana", 5],
  ["api", 4],
  ["schedule", 3],
  ["cli", 2],
  ["web", 2],
];

/* ----------------------------------- main ---------------------------------- */

async function truncateAll() {
  // Order respects FK dependencies; CASCADE handles the rest.
  await db.execute(sql`
    TRUNCATE TABLE
      marketplace_installs,
      agent_runs,
      agent_events,
      certification_checks,
      certifications,
      agent_relationships,
      agent_capabilities,
      agent_versions,
      agents,
      discovered_agents,
      sources
    RESTART IDENTITY CASCADE
  `);
}

async function seedSources() {
  const rows = await db
    .insert(sources)
    .values([
      {
        kind: "github_repo",
        owner: "soofi-xyz",
        repo: "soofi-xyz-team-kit",
        branch: "main",
        pathGlobs: ["agents/*.md", ".claude/agents/*.md", "**/*.agent.md"],
        label: "Soofi Team Kit — Agents",
        enabled: true,
        notes:
          "Primary source of record. Pokémon-named specialist agents for the soofi.xyz ecosystem.",
      },
      {
        kind: "github_repo",
        owner: "elephant-xyz",
        repo: "skills",
        branch: "main",
        pathGlobs: ["skills/*/SKILL.md"],
        label: "Elephant Skills — Capability Artifacts",
        enabled: true,
        notes:
          "Reusable skill artifacts treated as discoverable capabilities. Optional secondary source.",
      },
      {
        kind: "github_repo",
        owner: "soofi-xyz",
        repo: "communication-agents",
        branch: "main",
        pathGlobs: ["agents/*.md", "**/*.agent.md"],
        label: "Communication Agents (pending access)",
        enabled: false,
        notes: "Awaiting org access grant. Disabled until token scope is updated.",
      },
    ])
    .returning();
  return rows;
}

async function runDiscovery(sourceRows: Awaited<ReturnType<typeof seedSources>>) {
  const primary = sourceRows.find((s) => s.repo === "soofi-xyz-team-kit")!;
  console.log(`\n→ Scanning ${primary.owner}/${primary.repo} via live GitHub API...`);
  const result = await scanSource(primary, { allowFallback: true });
  console.log(
    `  discovery via ${result.via}: matched=${result.matched} inserted=${result.inserted} updated=${result.updated} skipped=${result.skipped}` +
      (result.errors.length ? ` errors=${result.errors.length}` : "")
  );
  if (result.errors.length) {
    for (const e of result.errors.slice(0, 3)) console.log(`    ! ${e}`);
  }

  // Best-effort scan of the elephant skills source (non-fatal).
  const elephant = sourceRows.find((s) => s.repo === "skills");
  if (elephant) {
    try {
      const r2 = await scanSource(elephant, { allowFallback: false });
      console.log(
        `  secondary ${elephant.owner}/${elephant.repo}: matched=${r2.matched} inserted=${r2.inserted}`
      );
    } catch (e) {
      console.log(
        `  secondary skills scan skipped: ${e instanceof Error ? e.message : String(e)}`
      );
    }
  }
  return result;
}

interface PromotionContext {
  index: number;
  lifecycle: string;
}

async function promoteAndEnrich() {
  // Load discovered agents from the primary repo only (the soofi agents).
  const discovered = await db
    .select()
    .from(discoveredAgents)
    .where(sql`${discoveredAgents.repoFullName} = 'soofi-xyz/soofi-xyz-team-kit'`);

  // Dedupe by raw name, preferring the canonical `agents/` directory over the
  // parallel `agents-copilot/*.agent.md` variants (same agents, Copilot format).
  const byName = new Map<string, (typeof discovered)[number]>();
  for (const d of discovered) {
    const key = (d.rawName ?? d.filePath).toLowerCase();
    const existing = byName.get(key);
    const prefersCanonical =
      d.filePath.startsWith("agents/") && !d.filePath.endsWith(".agent.md");
    if (!existing || (prefersCanonical && !existing.filePath.startsWith("agents/"))) {
      byName.set(key, d);
    }
  }
  const unique = Array.from(byName.values());

  // Sort deterministically by raw name so the lifecycle assignment is stable.
  unique.sort((a, b) =>
    (a.rawName ?? a.filePath).localeCompare(b.rawName ?? b.filePath)
  );

  console.log(
    `\n→ Promoting from ${unique.length} unique agents (deduped from ${discovered.length} discovered files)...`
  );

  // Leave the last N discovered un-promoted (so discovery→promotion demo has material).
  const leaveDiscovered = Math.max(4, unique.length - LIFECYCLE_PLAN.length);
  const toPromote = unique.slice(0, unique.length - leaveDiscovered);

  const created: Array<{
    agentId: string;
    slug: string;
    name: string;
    lifecycle: string;
    body: string;
    description: string;
    discoveredId: string;
    commitSha: string | null;
    sourceFileUrl: string | null;
    repoFullName: string;
    model: string | null;
    runsWeight: number;
  }> = [];

  for (let i = 0; i < toPromote.length; i++) {
    const d = toPromote[i];
    const lifecycle = LIFECYCLE_PLAN[i] ?? "registered";
    const ctx: PromotionContext = { index: i, lifecycle };
    const name = (d.rawName ?? d.filePath.split("/").pop() ?? `agent-${i}`).toLowerCase();
    const slug = name.replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const description = d.rawDescription ?? `The ${name} agent.`;
    const body = d.bodyExcerpt ?? "";
    const category = inferCategory(`${description} ${body}`);
    const teamSeed = hashStr(slug);
    const ownerTeam = OWNER_TEAMS[teamSeed % OWNER_TEAMS.length];
    const model = d.rawModel ?? "gpt-5.5-medium";

    const summary =
      description.split(/(?<=\.)\s/)[0]?.slice(0, 200) ?? description.slice(0, 200);

    const createdAt = daysAgo(randInt(40, 115));
    const versionStr = pick(["0.9.0", "1.0.0", "1.1.0", "1.2.0", "0.4.0", "2.0.0"]);

    const [agent] = await db
      .insert(agents)
      .values({
        slug,
        name,
        displayName: titleizeName(name),
        summary,
        longDescription: description,
        category,
        ownerTeam,
        ownerContact: `${slug}-team@soofi.xyz`,
        sourceRepo: d.repoFullName,
        sourceFileUrl: d.fileUrl,
        model,
        runtime: model.startsWith("gpt") ? "Cursor / OpenAI Responses" : "Bedrock Runtime",
        homepageUrl: `https://soofi.xyz/agents/${slug}`,
        docsUrl: d.fileUrl ?? undefined,
        lifecycleStatus: lifecycle,
        currentVersion: versionStr,
        discoveredAgentId: d.id,
        publishedToMarketplace: false,
        tags: [category.toLowerCase(), ownerTeam.split(" ")[0].toLowerCase()],
        createdAt,
        updatedAt: createdAt,
      })
      .returning();

    // Mark discovered as promoted.
    await db
      .update(discoveredAgents)
      .set({ status: "promoted", promotedAgentId: agent.id })
      .where(sql`${discoveredAgents.id} = ${d.id}`);

    // Versions (1-3).
    const versionCount = randInt(1, 3);
    const versionNames = ["0.4.0", "0.9.0", "1.0.0", "1.1.0", "1.2.0", "2.0.0"].slice(
      0,
      versionCount
    );
    for (let v = 0; v < versionCount; v++) {
      const isCurrent = v === versionCount - 1;
      await db.insert(agentVersions).values({
        agentId: agent.id,
        version: isCurrent ? versionStr : versionNames[v],
        changelog:
          v === 0
            ? "Initial registration from discovered definition."
            : pick([
                "Tightened input contract and added schema validation.",
                "Externalized state to durable store; idempotent retries.",
                "Added structured logging + tracing.",
                "Expanded skill coverage and tool registration.",
              ]),
        sourceCommitSha: d.commitSha,
        frontmatter: d.rawFrontmatter ?? {},
        body: d.bodyExcerpt,
        isCurrent,
        createdAt: daysAgo(randInt(5, 35) + (versionCount - v) * 5),
      });
    }

    // Capabilities.
    const caps = extractCapabilities(description, body, name);
    if (caps.length) {
      await db.insert(agentCapabilities).values(
        caps.map((c) => ({
          agentId: agent.id,
          kind: c.kind,
          name: c.name,
          detail: c.detail ?? null,
        }))
      );
    }

    // popularity weight: certified > in_review > others; some randomness.
    const runsWeight =
      (lifecycle === "certified" ? 6 : lifecycle === "in_review" ? 3 : lifecycle === "deprecated" ? 1 : 2) +
      randInt(0, 3);

    created.push({
      agentId: agent.id,
      slug,
      name,
      lifecycle,
      body,
      description,
      discoveredId: d.id,
      commitSha: d.commitSha,
      sourceFileUrl: d.fileUrl,
      repoFullName: d.repoFullName,
      model,
      runsWeight,
    });

    // Registration event for everyone.
    await db.insert(agentEvents).values({
      agentId: agent.id,
      eventType: "registered",
      fromStatus: "discovered",
      toStatus: "registered",
      actor: "discovery-bot",
      note: `Promoted from ${d.repoFullName} (${d.filePath}).`,
      createdAt,
    });
  }

  // Mark the non-canonical duplicate files (agents-copilot/*.agent.md) of
  // already-promoted names as `ignored`, so the discovery queue only shows
  // genuinely un-promoted, distinct agents as `new`.
  const promotedNames = new Set(toPromote.map((d) => (d.rawName ?? "").toLowerCase()));
  for (const d of discovered) {
    if (d.status !== "new") continue;
    const name = (d.rawName ?? "").toLowerCase();
    const isDuplicateOfPromoted =
      promotedNames.has(name) && !toPromote.some((p) => p.id === d.id);
    if (isDuplicateOfPromoted) {
      await db
        .update(discoveredAgents)
        .set({ status: "ignored" })
        .where(sql`${discoveredAgents.id} = ${d.id}`);
    }
  }

  return created;
}

type Created = Awaited<ReturnType<typeof promoteAndEnrich>>;

async function seedRelationships(created: Created) {
  console.log(`\n→ Building agent relationships...`);
  const bySlug = new Map(created.map((c) => [c.slug, c]));
  const router = created.find((c) => c.slug === "arceus") ?? created[0];

  // Router invokes a spread of other agents.
  const targets = created.filter((c) => c.slug !== router.slug).slice(0, 8);
  for (const t of targets) {
    await db.insert(agentRelationships).values({
      fromAgentId: router.agentId,
      toAgentId: t.agentId,
      relationshipType: "invokes",
      targetName: t.name,
      detail: "Routed by master router based on task fit.",
    });
  }

  // Some plausible domain edges.
  const edges: Array<[string, string, string, string]> = [
    ["oracle", "data_source", "Lee County Property DB", "County appraisal & permit records"],
    ["oracle", "depends_on", "elephant-xyz/skills", "Drives onboard-county + stage skills"],
    ["alakazam", "skill", "build-rag-systems", "RAG migration + retrieval playbook"],
    ["machamp", "tool", "Step Functions Distributed Map", "Batch orchestration"],
    ["xatu", "invokes", "wigglytuff", "Hands off to template management"],
    ["xatu", "invokes", "chatot", "Hands off suppression ownership"],
    ["sylveon", "data_source", "Figma", "Design source of truth"],
    ["abra", "tool", "OR-Tools", "Solver core"],
  ];
  for (const [fromSlug, type, targetName, detail] of edges) {
    const from = bySlug.get(fromSlug);
    if (!from) continue;
    const toAgent =
      type === "invokes" ? bySlug.get(targetName) : undefined;
    await db.insert(agentRelationships).values({
      fromAgentId: from.agentId,
      toAgentId: toAgent?.agentId ?? null,
      relationshipType: type,
      targetName: toAgent?.name ?? targetName,
      detail,
    });
  }
}

function buildChecks(lifecycle: string) {
  // Decide a result distribution by lifecycle.
  return QC_CHECKLIST.map((c) => {
    let result: string;
    const r = rand();
    if (lifecycle === "certified") {
      result = r < 0.86 ? "pass" : r < 0.96 ? "partial" : "na";
    } else if (lifecycle === "in_review") {
      result = r < 0.55 ? "pass" : r < 0.78 ? "partial" : r < 0.9 ? "fail" : "na";
    } else if (lifecycle === "changes_requested") {
      result = r < 0.45 ? "pass" : r < 0.72 ? "partial" : r < 0.95 ? "fail" : "blocked";
    } else {
      // rejected
      result = r < 0.3 ? "pass" : r < 0.5 ? "partial" : r < 0.9 ? "fail" : "blocked";
    }
    let note: string | null = null;
    if (result === "fail")
      note = pick([
        "Hardcoded credential found in handler.",
        "No durable state store; relies on in-memory map.",
        "Missing webhook signature verification.",
        "End-to-end verification not provided.",
      ]);
    else if (result === "partial")
      note = pick([
        "Contract present but not fully typed.",
        "Logs structured but include verbose payloads.",
        "Tests pass locally; CI lane missing.",
        "Docs cover usage but not reuse.",
      ]);
    return {
      category: c.category,
      item: c.item,
      result,
      weight: c.weight,
      note,
    };
  });
}

function scoreFromChecks(checks: ReturnType<typeof buildChecks>): number {
  const value: Record<string, number> = { pass: 1, partial: 0.5, na: 1, fail: 0, blocked: 0 };
  let num = 0;
  let den = 0;
  for (const c of checks) {
    den += c.weight;
    num += c.weight * (value[c.result] ?? 0);
  }
  return Math.round((num / Math.max(den, 1)) * 100);
}

async function seedCertifications(created: Created) {
  console.log(`\n→ Generating certifications + checks + audit trail...`);
  for (const c of created) {
    const needsCert = [
      "certified",
      "in_review",
      "changes_requested",
      "rejected",
    ].includes(c.lifecycle);
    if (!needsCert) {
      // Deprecated/suspended were once certified — give them a historical cert too.
      if (c.lifecycle === "deprecated" || c.lifecycle === "suspended") {
        await seedOneCertification(c, "certified", true);
      }
      continue;
    }
    await seedOneCertification(c, c.lifecycle, false);
  }
}

async function seedOneCertification(
  c: Created[number],
  certOutcome: string,
  historical: boolean
) {
  // map lifecycle -> certification status
  const certStatus =
    certOutcome === "certified"
      ? "certified"
      : certOutcome === "in_review"
        ? "in_review"
        : certOutcome === "changes_requested"
          ? "changes_requested"
          : "rejected";

  const checks = buildChecks(certStatus === "in_review" ? "in_review" : certStatus);
  const score = scoreFromChecks(checks);
  const [reviewerName, reviewerRole] = pick(REVIEWERS);
  const submittedAt = daysAgo(randInt(10, 60));
  const decided = certStatus !== "in_review";
  const decidedAt = decided
    ? new Date(submittedAt.getTime() + randInt(1, 6) * 86400000)
    : null;

  const decisionSummary = decided
    ? certStatus === "certified"
      ? "Meets all critical gates. Secrets via Secrets Manager, durable state, structured telemetry, tests green. Approved for marketplace."
      : certStatus === "changes_requested"
        ? "Solid foundation but blocking gaps: tighten typed contract, externalize state, and add dedupe verification before re-review."
        : "Multiple critical failures: hardcoded secrets and no durable state. Does not meet certification bar."
    : null;

  const [cert] = await db
    .insert(certifications)
    .values({
      agentId: c.agentId,
      version: "1.0.0",
      status: certStatus,
      reviewerName,
      reviewerRole,
      submittedAt,
      decidedAt,
      decisionSummary,
      score: certStatus === "in_review" ? null : score,
      evaluation: {
        passed: checks.filter((x) => x.result === "pass").length,
        partial: checks.filter((x) => x.result === "partial").length,
        failed: checks.filter((x) => x.result === "fail").length,
        integrationUx: pick(["Excellent", "Good", "Fair", "Poor"]),
      },
      createdAt: submittedAt,
    })
    .returning();

  await db.insert(certificationChecks).values(
    checks.map((x) => ({
      certificationId: cert.id,
      category: x.category,
      item: x.item,
      result: x.result,
      weight: x.weight,
      note: x.note,
    }))
  );

  // Audit trail events.
  await db.insert(agentEvents).values({
    agentId: c.agentId,
    eventType: "submitted_for_review",
    fromStatus: "registered",
    toStatus: "in_review",
    actor: c.slug + "-owner",
    note: `Submitted v1.0.0 for certification review.`,
    createdAt: submittedAt,
  });

  if (decided && decidedAt) {
    const toStatus =
      certStatus === "certified"
        ? "certified"
        : certStatus === "changes_requested"
          ? "changes_requested"
          : "rejected";
    await db.insert(agentEvents).values({
      agentId: c.agentId,
      eventType: `decision_${toStatus}`,
      fromStatus: "in_review",
      toStatus,
      actor: reviewerName,
      note: decisionSummary ?? null,
      createdAt: decidedAt,
    });
  }

  // For deprecated/suspended (historical certified), add the later lifecycle event + publish.
  if (historical && decidedAt) {
    await db
      .update(agents)
      .set({
        publishedToMarketplace: true,
        marketplacePublishedAt: new Date(decidedAt.getTime() + 86400000),
      })
      .where(sql`${agents.id} = ${c.agentId}`);

    await db.insert(agentEvents).values({
      agentId: c.agentId,
      eventType: "published",
      fromStatus: "certified",
      toStatus: "certified",
      actor: reviewerName,
      note: "Published to marketplace.",
      createdAt: new Date(decidedAt.getTime() + 86400000),
    });

    const laterStatus = c.lifecycle; // deprecated | suspended
    await db.insert(agentEvents).values({
      agentId: c.agentId,
      eventType: laterStatus === "deprecated" ? "deprecated" : "suspended",
      fromStatus: "certified",
      toStatus: laterStatus,
      actor: pick(REVIEWERS)[0],
      note:
        laterStatus === "deprecated"
          ? "Superseded by a newer agent; marked deprecated."
          : "Suspended pending security remediation (secret rotation).",
      createdAt: daysAgo(randInt(3, 20)),
    });

    // Suspended agents are pulled from the marketplace.
    if (laterStatus === "suspended") {
      await db
        .update(agents)
        .set({ publishedToMarketplace: false })
        .where(sql`${agents.id} = ${c.agentId}`);
    }
  }

  // Promote certified agents into marketplace publication (most of them).
  if (certStatus === "certified" && !historical) {
    // Leave the first certified agent unpublished so the "publish to marketplace"
    // demo always has a candidate; publish the rest.
    certifiedSeen += 1;
    const publish = certifiedSeen > 1;
    if (publish && decidedAt) {
      await db
        .update(agents)
        .set({
          publishedToMarketplace: true,
          marketplacePublishedAt: new Date(decidedAt.getTime() + randInt(0, 4) * 86400000),
        })
        .where(sql`${agents.id} = ${c.agentId}`);
      await db.insert(agentEvents).values({
        agentId: c.agentId,
        eventType: "published",
        fromStatus: "certified",
        toStatus: "certified",
        actor: pick(REVIEWERS)[0],
        note: "Published to marketplace.",
        createdAt: new Date(decidedAt.getTime() + 86400000),
      });
    }
  }
}

async function seedRuns(created: Created) {
  console.log(`\n→ Generating agent run history (~90 days)...`);
  const rows: (typeof agentRuns.$inferInsert)[] = [];
  for (const c of created) {
    // Active agents only get meaningful run volume.
    const isActive = !["rejected", "discovered"].includes(c.lifecycle);
    if (!isActive) continue;
    const baseRuns = c.runsWeight * randInt(20, 55);
    const total = c.lifecycle === "deprecated" ? Math.floor(baseRuns * 0.4) : baseRuns;

    for (let i = 0; i < total; i++) {
      // Bias runs toward recent days for active agents; deprecated skew older.
      const dayBias = rand();
      const dayOffset =
        c.lifecycle === "deprecated"
          ? randInt(30, 90)
          : Math.floor(Math.pow(dayBias, 1.6) * 90);
      const startedAt = daysAgo(dayOffset);
      startedAt.setHours(randInt(0, 23), randInt(0, 59), randInt(0, 59), 0);

      const status = weightedPick<string>([
        ["success", 90],
        ["error", 7],
        ["timeout", 3],
      ]);
      const duration =
        status === "timeout"
          ? randInt(28000, 60000)
          : randInt(800, 14000);
      const tokensIn = randInt(400, 9000);
      const tokensOut = randInt(120, 4200);
      const cost = ((tokensIn * 0.000003 + tokensOut * 0.000012) * randInt(8, 14)) / 10;

      rows.push({
        agentId: c.agentId,
        runKey: `run_${hashStr(c.slug + i).toString(36)}`,
        status,
        startedAt,
        durationMs: duration,
        invokedBy: pick(["asana-webhook", "scheduler", "developer-cli", "api-client", "ops-console"]),
        channel: weightedPick<string>(CHANNELS),
        tokensIn,
        tokensOut,
        costUsd: cost.toFixed(4),
        trigger: pick([
          "task.created",
          "schedule.daily",
          "manual.invoke",
          "webhook.received",
          "pipeline.stage",
        ]),
      });
    }
  }
  // Batch insert in chunks to avoid huge single statements.
  const CHUNK = 500;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.insert(agentRuns).values(rows.slice(i, i + CHUNK));
  }
  return rows.length;
}

async function seedInstalls(created: Created) {
  console.log(`\n→ Generating marketplace installs...`);
  const published = await db
    .select()
    .from(agents)
    .where(sql`${agents.publishedToMarketplace} = true`);

  let count = 0;
  for (const a of published) {
    const installCount = randInt(2, 9);
    const values: (typeof marketplaceInstalls.$inferInsert)[] = [];
    for (let i = 0; i < installCount; i++) {
      values.push({
        agentId: a.id,
        installerTeam: pick(OWNER_TEAMS),
        environment: weightedPick<string>([
          ["prod", 5],
          ["staging", 3],
          ["dev", 4],
        ]),
        installedAt: daysAgo(randInt(1, 70)),
      });
    }
    if (values.length) {
      await db.insert(marketplaceInstalls).values(values);
      count += values.length;
    }
  }
  return count;
}

async function printCounts() {
  const tables: Array<[string, any]> = [
    ["sources", sources],
    ["discovered_agents", discoveredAgents],
    ["agents", agents],
    ["agent_versions", agentVersions],
    ["agent_capabilities", agentCapabilities],
    ["agent_relationships", agentRelationships],
    ["certifications", certifications],
    ["certification_checks", certificationChecks],
    ["agent_events", agentEvents],
    ["agent_runs", agentRuns],
    ["marketplace_installs", marketplaceInstalls],
  ];
  console.log(`\n========== ROW COUNTS ==========`);
  for (const [label, table] of tables) {
    const r = await db.select({ c: sql<number>`count(*)::int` }).from(table);
    console.log(`  ${label.padEnd(22)} ${r[0].c}`);
  }
}

async function printDemoInfo() {
  const certified = await db
    .select({ slug: agents.slug, pub: agents.publishedToMarketplace, status: agents.lifecycleStatus })
    .from(agents)
    .where(sql`${agents.lifecycleStatus} = 'certified'`);
  const published = certified.filter((c) => c.pub);
  console.log(`\n========== DEMO POINTERS ==========`);
  console.log(
    `  Certified agents (${certified.length}): ${certified.map((c) => c.slug).join(", ")}`
  );
  console.log(
    `  Published to marketplace (${published.length}): ${published.map((c) => c.slug).join(", ")}`
  );
  const discoveredNotPromoted = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(discoveredAgents)
    .where(sql`${discoveredAgents.status} = 'new'`);
  console.log(`  Discovered (not yet promoted): ${discoveredNotPromoted[0].c}`);
}

async function main() {
  console.log("=== Agent Network seed ===");
  console.log("Truncating existing data...");
  await truncateAll();

  const sourceRows = await seedSources();
  console.log(`Inserted ${sourceRows.length} discovery sources.`);

  await runDiscovery(sourceRows);

  const created = await promoteAndEnrich();
  console.log(`Promoted ${created.length} agents into the registry.`);

  await seedRelationships(created);
  await seedCertifications(created);
  const runCount = await seedRuns(created);
  console.log(`  inserted ${runCount} agent runs.`);
  const installCount = await seedInstalls(created);
  console.log(`  inserted ${installCount} marketplace installs.`);

  await printCounts();
  await printDemoInfo();

  console.log("\n✓ Seed complete.");
  process.exit(0);
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
