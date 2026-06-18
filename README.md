# Agent Network — Registration & Certification Platform

> The **system of record** for AI agents across the soofi.xyz ecosystem: discover agents from GitHub, register them, run a certification review workflow, and publish certified agents to a marketplace.

A centralized registry that takes agents through their full lifecycle — **Discovered → Registered → In Review → Changes Requested → Certified → Rejected / Deprecated / Suspended** — with real GitHub discovery, a structured certification QC workflow, network usage metrics, and a marketplace that only ever lists certified agents.

The original milestone brief is preserved in [`SPEC.md`](./SPEC.md).

---

## Quickstart

```bash
GITHUB_TOKEN=ghp_your_token docker compose up --build
# → http://localhost:8081
```

On first boot the **seeder** runs a **live `api.github.com` scan** of `soofi-xyz/soofi-xyz-team-kit` (and `elephant-xyz/skills`), discovers the real agent definition files, promotes most into the registry across the full lifecycle spectrum, and generates certifications, version history, run metrics, and marketplace installs. A `GITHUB_TOKEN` (any classic/fine-grained token with public-repo read) is recommended; without it the seeder falls back to bundled fixtures so the catalog is never empty.

### Local dev (without Docker)
```bash
npm install
echo "DATABASE_URL=postgres://user:pass@localhost:5432/agent_network" > .env.local
echo "GITHUB_TOKEN=ghp_your_token" >> .env.local
npm run db:push
node --env-file=.env.local --import tsx src/db/seed.ts   # live discovery + seed
npm run dev                                               # http://localhost:3000
```

---

## What's inside

| Route | Purpose |
|---|---|
| `/` **Dashboard** | network KPIs, runs-over-time, lifecycle donut, certification outcomes, top agents by runs, lifecycle audit feed |
| `/registry` | searchable/filterable catalog of every agent (status, category, owner, text) |
| `/registry/[slug]` **Agent profile** | what it does / how it works, capabilities, dependencies & agent-to-agent edges, inputs/outputs, version history, certification status + checklist, usage metrics (success rate, p50/p95, tokens, cost, channels), install & reuse guidance |
| `/discovery` | configured GitHub sources with a live **"Scan repository"** action; discovered-agents table with **promote → registry** |
| `/certification` | review queue (in-review / changes-requested) + recently decided |
| `/certification/[slug]` **Review workspace** | the QC checklist grouped by gate, with **Certify / Request changes / Reject** decisions and certification history |
| `/marketplace` + `/marketplace/[slug]` | only **certified + published** agents; reuse-focused listing with install steps, certification badge, and usage stats |

## Highlights

- **Real GitHub discovery.** The scanner hits `api.github.com` with your token, walks the repo tree, matches agent-definition globs (`agents/*.md`, `.claude/agents/*.md`, `*.agent.md`), parses YAML frontmatter (`name`, `description`, `model`) with a tolerant fallback, and upserts into `discovered_agents`. The soofi team-kit yields ~30 real, Pokémon-named agents.
- **Lifecycle state machine** with a full audit trail (`agent_events`) — every transition is recorded with actor + timestamp.
- **Certification workflow** built from the real QC gates (Naming & Identity, Purpose & Runtime Boundaries, Capabilities & Contracts, Integration & Setup, Telemetry & Observability, State & Memory, Testing, Security, Documentation), each check scored pass / partial / fail / blocked / n/a.
- **Marketplace enforcement.** Non-certified (or unpublished, or deprecated) agents are excluded from the marketplace index *and* return 404 on their listing — enforced in the query, not the UI.
- **Network metrics.** Per-agent run history (channel, status, duration, tokens, cost) powers the dashboards and per-agent usage panels.

## Architecture

```
Next.js 15 (App Router, RSC + Server Actions) ──► Postgres (Drizzle ORM)
        │                                              ▲
        ├── GitHub discovery (api.github.com) ─────────┤  (scan → promote)
        └── certification workflow (server actions) ───┘  (submit → review → certify → publish)
```

Schema (`src/db/schema.ts`): `sources, discovered_agents, agents, agent_versions, agent_capabilities, agent_relationships, certifications, certification_checks, agent_events, agent_runs, marketplace_installs`.

## Demo flow

Discover from GitHub (`/discovery` → Scan) → promote a discovered agent into the registry → complete metadata → declare capabilities & dependencies → open a certification review and approve it (`/certification/[slug]`) → publish to the marketplace → explore the certified listing with install/usage guidance (`/marketplace/[slug]`) → see it all on the dashboard. Every **Demo Acceptance Criterion** in the brief is exercisable in the running app.

## Stack
Next.js 15 · React 19 · TypeScript · Tailwind v4 · Postgres + Drizzle ORM · GitHub REST API · gray-matter · Recharts.
