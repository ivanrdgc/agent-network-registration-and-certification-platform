"use server";

import { revalidatePath } from "next/cache";
import { eq, sql, and } from "drizzle-orm";
import { db } from "@/db/client";
import {
  sources,
  discoveredAgents,
  agents,
  agentVersions,
  agentCapabilities,
  agentEvents,
  certifications,
} from "@/db/schema";
import { scanSourceById } from "@/db/discover";
import { inferCategory, extractCapabilities } from "@/lib/extract";

const ACTOR = "platform-ops";

/* ------------------------------- discovery ---------------------------------- */

export async function scanSourceAction(sourceId: string) {
  const result = await scanSourceById(sourceId, { allowFallback: false });
  revalidatePath("/discovery");
  revalidatePath("/");
  return {
    ok: result.errors.length === 0 || result.matched > 0,
    matched: result.matched,
    inserted: result.inserted,
    updated: result.updated,
    via: result.via,
  };
}

export async function addSourceAction(formData: FormData) {
  const owner = String(formData.get("owner") ?? "").trim();
  const repo = String(formData.get("repo") ?? "").trim();
  const branch = String(formData.get("branch") ?? "main").trim() || "main";
  const label = String(formData.get("label") ?? "").trim() || `${owner}/${repo}`;
  const globsRaw = String(formData.get("pathGlobs") ?? "").trim();
  if (!owner || !repo) {
    return { ok: false, error: "Owner and repo are required." };
  }
  const pathGlobs = globsRaw
    ? globsRaw.split(",").map((g) => g.trim()).filter(Boolean)
    : ["agents/*.md", ".claude/agents/*.md", "**/*.agent.md"];

  await db.insert(sources).values({
    kind: "github_repo",
    owner,
    repo,
    branch,
    label,
    pathGlobs,
    enabled: true,
    notes: "Added via Discovery console.",
  });
  revalidatePath("/discovery");
  return { ok: true };
}

export async function promoteDiscoveredAction(discoveredId: string) {
  const rows = await db
    .select()
    .from(discoveredAgents)
    .where(eq(discoveredAgents.id, discoveredId))
    .limit(1);
  if (rows.length === 0) return { ok: false, error: "Discovered agent not found." };
  const d = rows[0];
  if (d.status === "promoted" && d.promotedAgentId) {
    return { ok: true, alreadyPromoted: true };
  }

  const baseName = (d.rawName ?? d.filePath.split("/").pop() ?? "agent")
    .toLowerCase()
    .replace(/\.(agent\.)?md$/, "");
  let slug = baseName.replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

  // Ensure slug uniqueness.
  const existing = await db.select({ slug: agents.slug }).from(agents).where(eq(agents.slug, slug));
  if (existing.length > 0) slug = `${slug}-${d.id.slice(0, 4)}`;

  const description = d.rawDescription ?? `The ${baseName} agent.`;
  const body = d.bodyExcerpt ?? "";
  const category = inferCategory(`${description} ${body}`);
  const model = d.rawModel ?? "gpt-5.5-medium";
  const summary = description.split(/(?<=\.)\s/)[0]?.slice(0, 200) ?? description.slice(0, 200);

  const [agent] = await db
    .insert(agents)
    .values({
      slug,
      name: baseName,
      displayName: baseName.charAt(0).toUpperCase() + baseName.slice(1),
      summary,
      longDescription: description,
      category,
      ownerTeam: "Unassigned",
      ownerContact: `${slug}-team@soofi.xyz`,
      sourceRepo: d.repoFullName,
      sourceFileUrl: d.fileUrl,
      model,
      runtime: model.startsWith("gpt") ? "Cursor / OpenAI Responses" : "Bedrock Runtime",
      docsUrl: d.fileUrl ?? undefined,
      lifecycleStatus: "registered",
      currentVersion: "0.1.0",
      discoveredAgentId: d.id,
      tags: [category.toLowerCase()],
    })
    .returning();

  await db.insert(agentVersions).values({
    agentId: agent.id,
    version: "0.1.0",
    changelog: "Initial registration from discovered definition.",
    sourceCommitSha: d.commitSha,
    frontmatter: d.rawFrontmatter ?? {},
    body: d.bodyExcerpt,
    isCurrent: true,
  });

  const caps = extractCapabilities(description, body, baseName);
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

  await db
    .update(discoveredAgents)
    .set({ status: "promoted", promotedAgentId: agent.id })
    .where(eq(discoveredAgents.id, d.id));

  await db.insert(agentEvents).values({
    agentId: agent.id,
    eventType: "registered",
    fromStatus: "discovered",
    toStatus: "registered",
    actor: ACTOR,
    note: `Promoted from ${d.repoFullName} (${d.filePath}).`,
  });

  revalidatePath("/discovery");
  revalidatePath("/registry");
  revalidatePath("/");
  return { ok: true, slug };
}

export async function ignoreDiscoveredAction(discoveredId: string) {
  await db
    .update(discoveredAgents)
    .set({ status: "ignored" })
    .where(eq(discoveredAgents.id, discoveredId));
  revalidatePath("/discovery");
  return { ok: true };
}

/* ----------------------------- certification -------------------------------- */

async function decideCertification(
  slug: string,
  decision: "certify" | "request_changes" | "reject",
  note: string
) {
  const agentRows = await db.select().from(agents).where(eq(agents.slug, slug)).limit(1);
  if (agentRows.length === 0) return { ok: false, error: "Agent not found." };
  const agent = agentRows[0];

  const certRows = await db
    .select()
    .from(certifications)
    .where(eq(certifications.agentId, agent.id))
    .orderBy(sql`${certifications.submittedAt} desc`)
    .limit(1);

  const map = {
    certify: { lifecycle: "certified", certStatus: "certified", event: "decision_certified" },
    request_changes: {
      lifecycle: "changes_requested",
      certStatus: "changes_requested",
      event: "decision_changes_requested",
    },
    reject: { lifecycle: "rejected", certStatus: "rejected", event: "decision_rejected" },
  }[decision];

  const now = new Date();

  if (certRows.length > 0) {
    await db
      .update(certifications)
      .set({
        status: map.certStatus,
        decidedAt: now,
        decisionSummary: note || null,
      })
      .where(eq(certifications.id, certRows[0].id));
  } else {
    // No existing certification (e.g. acting on a registered agent) — create one.
    await db.insert(certifications).values({
      agentId: agent.id,
      version: agent.currentVersion,
      status: map.certStatus,
      reviewerName: "Platform Ops",
      reviewerRole: "Reviewer",
      submittedAt: now,
      decidedAt: now,
      decisionSummary: note || null,
      score: decision === "certify" ? 90 : decision === "request_changes" ? 68 : 40,
    });
  }

  await db
    .update(agents)
    .set({ lifecycleStatus: map.lifecycle, updatedAt: now })
    .where(eq(agents.id, agent.id));

  await db.insert(agentEvents).values({
    agentId: agent.id,
    eventType: map.event,
    fromStatus: agent.lifecycleStatus,
    toStatus: map.lifecycle,
    actor: ACTOR,
    note: note || null,
  });

  revalidatePath(`/certification/${slug}`);
  revalidatePath(`/registry/${slug}`);
  revalidatePath("/certification");
  revalidatePath("/marketplace");
  revalidatePath("/");
  return { ok: true };
}

export async function certifyAction(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const note = String(formData.get("note") ?? "");
  return decideCertification(slug, "certify", note);
}

export async function requestChangesAction(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const note = String(formData.get("note") ?? "");
  return decideCertification(slug, "request_changes", note);
}

export async function rejectAction(formData: FormData) {
  const slug = String(formData.get("slug") ?? "");
  const note = String(formData.get("note") ?? "");
  return decideCertification(slug, "reject", note);
}

export async function submitForReviewAction(slug: string) {
  const agentRows = await db.select().from(agents).where(eq(agents.slug, slug)).limit(1);
  if (agentRows.length === 0) return { ok: false, error: "Agent not found." };
  const agent = agentRows[0];
  const now = new Date();

  await db
    .update(agents)
    .set({ lifecycleStatus: "in_review", updatedAt: now })
    .where(eq(agents.id, agent.id));

  await db.insert(certifications).values({
    agentId: agent.id,
    version: agent.currentVersion,
    status: "in_review",
    reviewerName: "Unassigned",
    reviewerRole: "Reviewer",
    submittedAt: now,
  });

  await db.insert(agentEvents).values({
    agentId: agent.id,
    eventType: "submitted_for_review",
    fromStatus: agent.lifecycleStatus,
    toStatus: "in_review",
    actor: ACTOR,
    note: "Submitted for certification review.",
  });

  revalidatePath(`/registry/${slug}`);
  revalidatePath("/certification");
  revalidatePath("/");
  return { ok: true };
}

/* ------------------------------ marketplace --------------------------------- */

export async function publishToMarketplaceAction(slug: string) {
  const agentRows = await db
    .select()
    .from(agents)
    .where(and(eq(agents.slug, slug), eq(agents.lifecycleStatus, "certified")))
    .limit(1);
  if (agentRows.length === 0) {
    return { ok: false, error: "Only certified agents can be published." };
  }
  const agent = agentRows[0];
  const now = new Date();

  await db
    .update(agents)
    .set({ publishedToMarketplace: true, marketplacePublishedAt: now, updatedAt: now })
    .where(eq(agents.id, agent.id));

  await db.insert(agentEvents).values({
    agentId: agent.id,
    eventType: "published",
    fromStatus: "certified",
    toStatus: "certified",
    actor: ACTOR,
    note: "Published to marketplace.",
  });

  revalidatePath(`/registry/${slug}`);
  revalidatePath("/marketplace");
  revalidatePath(`/marketplace/${slug}`);
  revalidatePath("/");
  return { ok: true };
}

export async function unpublishFromMarketplaceAction(slug: string) {
  const agentRows = await db.select().from(agents).where(eq(agents.slug, slug)).limit(1);
  if (agentRows.length === 0) return { ok: false, error: "Agent not found." };
  const agent = agentRows[0];
  await db
    .update(agents)
    .set({ publishedToMarketplace: false, updatedAt: new Date() })
    .where(eq(agents.id, agent.id));
  await db.insert(agentEvents).values({
    agentId: agent.id,
    eventType: "unpublished",
    fromStatus: agent.lifecycleStatus,
    toStatus: agent.lifecycleStatus,
    actor: ACTOR,
    note: "Removed from marketplace.",
  });
  revalidatePath(`/registry/${slug}`);
  revalidatePath("/marketplace");
  revalidatePath("/");
  return { ok: true };
}
