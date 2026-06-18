import { createHash } from "node:crypto";
import { eq, and } from "drizzle-orm";
import matter from "gray-matter";
import { db } from "./client";
import { sources, discoveredAgents, type Source } from "./schema";
import {
  getRepoTree,
  getFileContent,
  getBranchHeadSha,
  fileUrl,
  matchesAnyGlob,
} from "@/lib/github";

export interface ScanResult {
  sourceId: string;
  repoFullName: string;
  matched: number;
  inserted: number;
  updated: number;
  skipped: number;
  via: "github" | "local-fallback";
  errors: string[];
}

interface ParsedAgentFile {
  filePath: string;
  fileUrl: string | null;
  commitSha: string | null;
  rawName: string | null;
  rawDescription: string | null;
  rawModel: string | null;
  rawFrontmatter: Record<string, unknown>;
  bodyExcerpt: string;
  contentHash: string;
}

function bodyExcerptOf(body: string): string {
  const cleaned = body.replace(/\r/g, "").trim();
  return cleaned.slice(0, 1200);
}

/**
 * Tolerant line-based frontmatter parser. Real agent files sometimes contain
 * unquoted YAML scalar values with embedded colons (e.g. "Milestone scope: ...")
 * that break strict YAML. This fallback splits the `---` block and reads simple
 * top-level `key: value` pairs, folding continuation lines into the previous
 * scalar so a long description never swallows the following `model:` key.
 */
function looseFrontmatter(raw: string): {
  data: Record<string, unknown>;
  body: string;
} {
  const norm = raw.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(norm);
  if (!m) return { data: {}, body: norm };
  const [, fmBlock, body] = m;
  const data: Record<string, unknown> = {};
  let lastKey: string | null = null;
  const keyRe = /^([A-Za-z_][A-Za-z0-9_-]*):\s?(.*)$/;
  for (const line of fmBlock.split("\n")) {
    const km = keyRe.exec(line);
    if (km) {
      const key = km[1];
      let val = km[2].trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      // Coerce common booleans.
      if (val === "true" || val === "false") data[key] = val === "true";
      else data[key] = val;
      lastKey = key;
    } else if (lastKey && line.trim()) {
      // Continuation of the previous scalar (folded multi-line value).
      data[lastKey] = `${String(data[lastKey] ?? "")} ${line.trim()}`.trim();
    }
  }
  return { data, body };
}

function parseAgentMarkdown(
  raw: string,
  filePath: string,
  url: string | null,
  commitSha: string | null
): ParsedAgentFile {
  let data: Record<string, unknown> = {};
  let content = raw;
  try {
    const fm = matter(raw);
    data = fm.data as Record<string, unknown>;
    content = fm.content;
  } catch {
    // gray-matter (strict YAML) failed — fall back to a tolerant parser so we
    // never drop a real agent definition over an unquoted colon.
    const loose = looseFrontmatter(raw);
    data = loose.data;
    content = loose.body;
  }

  // If strict parsing succeeded but dropped a known scalar (e.g. a long
  // description folded over the `model:` line), backfill from the loose parser.
  if (
    typeof data.name !== "string" ||
    typeof data.model !== "string" ||
    typeof data.description !== "string"
  ) {
    const loose = looseFrontmatter(raw);
    for (const k of ["name", "description", "model"]) {
      if (typeof data[k] !== "string" && typeof loose.data[k] === "string") {
        data[k] = loose.data[k];
      }
    }
  }

  const contentHash = createHash("sha256").update(raw).digest("hex");
  return {
    filePath,
    fileUrl: url,
    commitSha,
    rawName:
      typeof data.name === "string"
        ? data.name
        : filePath.split("/").pop()?.replace(/\.(agent\.)?md$/, "") ?? null,
    rawDescription:
      typeof data.description === "string" ? data.description : null,
    rawModel: typeof data.model === "string" ? data.model : null,
    rawFrontmatter: data,
    bodyExcerpt: bodyExcerptOf(content),
    contentHash,
  };
}

async function upsertDiscovered(
  source: Source,
  repoFullName: string,
  parsed: ParsedAgentFile,
  counters: ScanResult
) {
  const existing = await db
    .select()
    .from(discoveredAgents)
    .where(
      and(
        eq(discoveredAgents.sourceId, source.id),
        eq(discoveredAgents.filePath, parsed.filePath)
      )
    )
    .limit(1);

  if (existing.length === 0) {
    await db.insert(discoveredAgents).values({
      sourceId: source.id,
      repoFullName,
      filePath: parsed.filePath,
      fileUrl: parsed.fileUrl,
      commitSha: parsed.commitSha,
      rawName: parsed.rawName,
      rawDescription: parsed.rawDescription,
      rawModel: parsed.rawModel,
      rawFrontmatter: parsed.rawFrontmatter,
      bodyExcerpt: parsed.bodyExcerpt,
      contentHash: parsed.contentHash,
      status: "new",
    });
    counters.inserted++;
  } else if (existing[0].contentHash !== parsed.contentHash) {
    await db
      .update(discoveredAgents)
      .set({
        repoFullName,
        fileUrl: parsed.fileUrl,
        commitSha: parsed.commitSha,
        rawName: parsed.rawName,
        rawDescription: parsed.rawDescription,
        rawModel: parsed.rawModel,
        rawFrontmatter: parsed.rawFrontmatter,
        bodyExcerpt: parsed.bodyExcerpt,
        contentHash: parsed.contentHash,
      })
      .where(eq(discoveredAgents.id, existing[0].id));
    counters.updated++;
  } else {
    counters.skipped++;
  }
}

/**
 * Optional local-filesystem fallback so the seed never produces an empty catalog
 * if the live API is briefly unreachable. Only used when allowFallback is true and
 * the GitHub scan throws. Reads from /tmp/refs/<repo>/<glob-dir>.
 */
async function localFallbackScan(
  source: Source,
  counters: ScanResult
): Promise<void> {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const repoFullName = `${source.owner}/${source.repo}`;
  const base = `/tmp/refs/${source.repo}`;

  // Walk the base dir and collect markdown files, then glob-filter by repo-relative path.
  async function walk(dir: string): Promise<string[]> {
    let out: string[] = [];
    let entries: import("node:fs").Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return out;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) out = out.concat(await walk(full));
      else if (e.isFile() && e.name.endsWith(".md")) out.push(full);
    }
    return out;
  }

  const all = await walk(base);
  for (const full of all) {
    const rel = path.relative(base, full);
    if (!matchesAnyGlob(rel, source.pathGlobs)) continue;
    counters.matched++;
    const raw = await fs.readFile(full, "utf8");
    const parsed = parseAgentMarkdown(
      raw,
      rel,
      fileUrl(source.owner, source.repo, source.branch, rel),
      null
    );
    await upsertDiscovered(source, repoFullName, parsed, counters);
  }
}

/**
 * Scan a single source via the live GitHub API. Falls back to a local clone
 * (when allowFallback) only if the API path fails outright.
 */
export async function scanSource(
  source: Source,
  opts: { allowFallback?: boolean } = {}
): Promise<ScanResult> {
  const repoFullName = `${source.owner}/${source.repo}`;
  const counters: ScanResult = {
    sourceId: source.id,
    repoFullName,
    matched: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    via: "github",
    errors: [],
  };

  try {
    const headSha = await getBranchHeadSha(
      source.owner,
      source.repo,
      source.branch
    );
    const tree = await getRepoTree(source.owner, source.repo, source.branch);
    const blobs = tree.tree.filter(
      (e) => e.type === "blob" && matchesAnyGlob(e.path, source.pathGlobs)
    );

    for (const blob of blobs) {
      counters.matched++;
      try {
        const raw = await getFileContent(
          source.owner,
          source.repo,
          source.branch,
          blob.path
        );
        const parsed = parseAgentMarkdown(
          raw,
          blob.path,
          fileUrl(source.owner, source.repo, source.branch, blob.path),
          headSha
        );
        await upsertDiscovered(source, repoFullName, parsed, counters);
      } catch (err) {
        counters.errors.push(
          `${blob.path}: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }
  } catch (err) {
    counters.errors.push(
      `tree: ${err instanceof Error ? err.message : String(err)}`
    );
    if (opts.allowFallback) {
      counters.via = "local-fallback";
      await localFallbackScan(source, counters);
    } else {
      throw err;
    }
  }

  // Update source bookkeeping.
  const totalForSource = await db
    .select({ id: discoveredAgents.id })
    .from(discoveredAgents)
    .where(eq(discoveredAgents.sourceId, source.id));

  await db
    .update(sources)
    .set({
      lastScannedAt: new Date(),
      discoveredCount: totalForSource.length,
    })
    .where(eq(sources.id, source.id));

  return counters;
}

/**
 * Scan a source by id (used by the Server Action on /discovery).
 */
export async function scanSourceById(
  sourceId: string,
  opts: { allowFallback?: boolean } = {}
): Promise<ScanResult> {
  const rows = await db
    .select()
    .from(sources)
    .where(eq(sources.id, sourceId))
    .limit(1);
  if (rows.length === 0) throw new Error(`Source ${sourceId} not found`);
  return scanSource(rows[0], opts);
}

// Allow running directly: `node --env-file=.env.local --import tsx src/db/discover.ts`
if (process.argv[1] && process.argv[1].endsWith("discover.ts")) {
  (async () => {
    const all = await db.select().from(sources).where(eq(sources.enabled, true));
    for (const s of all) {
      const r = await scanSource(s, { allowFallback: true });
      // eslint-disable-next-line no-console
      console.log(
        `Scanned ${r.repoFullName} via ${r.via}: matched=${r.matched} inserted=${r.inserted} updated=${r.updated} skipped=${r.skipped}` +
          (r.errors.length ? ` errors=${r.errors.length}` : "")
      );
    }
    process.exit(0);
  })();
}
