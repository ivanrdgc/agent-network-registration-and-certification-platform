import {
  pgTable,
  uuid,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";

/**
 * Discovery sources — GitHub repos (or other kinds) scanned for agent definition files.
 */
export const sources = pgTable("sources", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: text("kind").notNull().default("github_repo"),
  owner: text("owner").notNull(),
  repo: text("repo").notNull(),
  branch: text("branch").notNull().default("main"),
  pathGlobs: text("path_globs").array().notNull(),
  label: text("label"),
  enabled: boolean("enabled").notNull().default(true),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
  lastScannedAt: timestamp("last_scanned_at", { withTimezone: true }),
  discoveredCount: integer("discovered_count").notNull().default(0),
  notes: text("notes"),
});

/**
 * Raw agent definition files discovered from a source, before promotion into the registry.
 */
export const discoveredAgents = pgTable("discovered_agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  sourceId: uuid("source_id")
    .notNull()
    .references(() => sources.id, { onDelete: "cascade" }),
  repoFullName: text("repo_full_name").notNull(),
  filePath: text("file_path").notNull(),
  fileUrl: text("file_url"),
  commitSha: text("commit_sha"),
  rawName: text("raw_name"),
  rawDescription: text("raw_description"),
  rawModel: text("raw_model"),
  rawFrontmatter: jsonb("raw_frontmatter"),
  bodyExcerpt: text("body_excerpt"),
  contentHash: text("content_hash").notNull(),
  discoveredAt: timestamp("discovered_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  status: text("status").notNull().default("new"), // new | promoted | ignored
  promotedAgentId: uuid("promoted_agent_id"),
});

/**
 * The agent registry — the system of record. Each agent flows through a lifecycle.
 */
export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  displayName: text("display_name"),
  summary: text("summary"),
  longDescription: text("long_description"),
  category: text("category"),
  ownerTeam: text("owner_team"),
  ownerContact: text("owner_contact"),
  sourceRepo: text("source_repo"),
  sourceFileUrl: text("source_file_url"),
  model: text("model"),
  runtime: text("runtime"),
  homepageUrl: text("homepage_url"),
  docsUrl: text("docs_url"),
  // discovered | registered | in_review | changes_requested | certified | rejected | deprecated | suspended
  lifecycleStatus: text("lifecycle_status").notNull().default("discovered"),
  currentVersion: text("current_version").notNull().default("0.1.0"),
  discoveredAgentId: uuid("discovered_agent_id"),
  publishedToMarketplace: boolean("published_to_marketplace")
    .notNull()
    .default(false),
  marketplacePublishedAt: timestamp("marketplace_published_at", {
    withTimezone: true,
  }),
  tags: text("tags").array(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agentVersions = pgTable("agent_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  version: text("version").notNull(),
  changelog: text("changelog"),
  sourceCommitSha: text("source_commit_sha"),
  frontmatter: jsonb("frontmatter"),
  body: text("body"),
  isCurrent: boolean("is_current").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agentCapabilities = pgTable("agent_capabilities", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  // capability | tool | skill | integration | aws_service | internal_product | input | output | dependency
  kind: text("kind").notNull(),
  name: text("name").notNull(),
  detail: text("detail"),
});

export const agentRelationships = pgTable("agent_relationships", {
  id: uuid("id").primaryKey().defaultRandom(),
  fromAgentId: uuid("from_agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  toAgentId: uuid("to_agent_id"),
  // invokes | depends_on | tool | data_source | mcp | skill
  relationshipType: text("relationship_type").notNull(),
  targetName: text("target_name"),
  detail: text("detail"),
});

export const certifications = pgTable("certifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  version: text("version"),
  // in_review | changes_requested | certified | rejected
  status: text("status").notNull(),
  reviewerName: text("reviewer_name"),
  reviewerRole: text("reviewer_role"),
  submittedAt: timestamp("submitted_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  decisionSummary: text("decision_summary"),
  score: integer("score"),
  evaluation: jsonb("evaluation"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const certificationChecks = pgTable("certification_checks", {
  id: uuid("id").primaryKey().defaultRandom(),
  certificationId: uuid("certification_id")
    .notNull()
    .references(() => certifications.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  item: text("item").notNull(),
  // pass | partial | fail | blocked | na
  result: text("result").notNull(),
  weight: integer("weight").notNull().default(1),
  note: text("note"),
});

export const agentEvents = pgTable("agent_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status"),
  actor: text("actor"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  runKey: text("run_key"),
  // success | error | timeout
  status: text("status").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  durationMs: integer("duration_ms"),
  invokedBy: text("invoked_by"),
  // asana | api | cli | schedule | web
  channel: text("channel"),
  tokensIn: integer("tokens_in"),
  tokensOut: integer("tokens_out"),
  costUsd: numeric("cost_usd", { precision: 10, scale: 4 }),
  trigger: text("trigger"),
});

export const marketplaceInstalls = pgTable("marketplace_installs", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id")
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  installerTeam: text("installer_team"),
  // prod | staging | dev
  environment: text("environment"),
  installedAt: timestamp("installed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// Convenience type exports
export type Source = typeof sources.$inferSelect;
export type DiscoveredAgent = typeof discoveredAgents.$inferSelect;
export type Agent = typeof agents.$inferSelect;
export type AgentVersion = typeof agentVersions.$inferSelect;
export type AgentCapability = typeof agentCapabilities.$inferSelect;
export type AgentRelationship = typeof agentRelationships.$inferSelect;
export type Certification = typeof certifications.$inferSelect;
export type CertificationCheck = typeof certificationChecks.$inferSelect;
export type AgentEvent = typeof agentEvents.$inferSelect;
export type AgentRun = typeof agentRuns.$inferSelect;
export type MarketplaceInstall = typeof marketplaceInstalls.$inferSelect;
