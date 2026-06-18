/**
 * Minimal GitHub REST client used by the discovery scanner.
 * Hits the live api.github.com using GITHUB_TOKEN.
 */

const API = "https://api.github.com";

function authHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN;
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "agent-network-platform",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export interface RepoTreeEntry {
  path: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
  url?: string;
}

export interface RepoTree {
  sha: string;
  truncated: boolean;
  tree: RepoTreeEntry[];
}

/**
 * Resolve the SHA the branch points at (so we can build stable file URLs / commit refs).
 */
export async function getBranchHeadSha(
  owner: string,
  repo: string,
  branch: string
): Promise<string | null> {
  const res = await fetch(
    `${API}/repos/${owner}/${repo}/branches/${encodeURIComponent(branch)}`,
    { headers: authHeaders(), cache: "no-store" }
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { commit?: { sha?: string } };
  return json.commit?.sha ?? null;
}

/**
 * Fetch the full recursive git tree for a branch.
 */
export async function getRepoTree(
  owner: string,
  repo: string,
  branch: string
): Promise<RepoTree> {
  const res = await fetch(
    `${API}/repos/${owner}/${repo}/git/trees/${encodeURIComponent(
      branch
    )}?recursive=1`,
    { headers: authHeaders(), cache: "no-store" }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `GitHub tree fetch failed (${res.status}) for ${owner}/${repo}@${branch}: ${body.slice(
        0,
        200
      )}`
    );
  }
  return (await res.json()) as RepoTree;
}

/**
 * Fetch raw file content via raw.githubusercontent.com (cheaper than the contents API).
 * Falls back to the contents API if the raw host fails.
 */
export async function getFileContent(
  owner: string,
  repo: string,
  branch: string,
  path: string
): Promise<string> {
  const rawUrl = `https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
  const rawRes = await fetch(rawUrl, {
    headers: { "User-Agent": "agent-network-platform" },
    cache: "no-store",
  });
  if (rawRes.ok) return rawRes.text();

  // Fallback: contents API (base64-encoded).
  const res = await fetch(
    `${API}/repos/${owner}/${repo}/contents/${path
      .split("/")
      .map(encodeURIComponent)
      .join("/")}?ref=${encodeURIComponent(branch)}`,
    { headers: authHeaders(), cache: "no-store" }
  );
  if (!res.ok) {
    throw new Error(
      `GitHub content fetch failed (${res.status}) for ${path}`
    );
  }
  const json = (await res.json()) as { content?: string; encoding?: string };
  if (json.content && json.encoding === "base64") {
    return Buffer.from(json.content, "base64").toString("utf8");
  }
  return json.content ?? "";
}

export function fileUrl(
  owner: string,
  repo: string,
  branch: string,
  path: string
): string {
  return `https://github.com/${owner}/${repo}/blob/${branch}/${path}`;
}

/**
 * Translate a simple glob (supporting `*`, `**`, `?`) into a RegExp.
 *  - `*`  matches anything except `/`
 *  - `**` matches anything including `/`
 *  - `?`  matches a single non-`/` char
 */
export function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        // ** => match across path separators
        re += ".*";
        i++;
        // swallow a trailing slash after ** so `**/x` also matches top-level `x`
        if (glob[i + 1] === "/") {
          re += "(?:/)?";
          i++;
        }
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if (".+^${}()|[]\\".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp("^" + re + "$");
}

export function matchesAnyGlob(path: string, globs: string[]): boolean {
  return globs.some((g) => globToRegExp(g).test(path));
}
