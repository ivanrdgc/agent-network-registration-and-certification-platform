/**
 * The certification QC criteria — the real review gates. Shared by the seed
 * (to generate certification_checks) and the certification review workspace.
 */

export interface QcItem {
  category: string;
  item: string;
  weight: number;
}

export const QC_CHECKLIST: QcItem[] = [
  // Naming & Identity
  { category: "Naming & Identity", item: "Name is unique kebab-case", weight: 1 },
  { category: "Naming & Identity", item: "Runtime repo follows <name>-agent convention", weight: 1 },
  { category: "Naming & Identity", item: "Naming rationale documented", weight: 1 },

  // Purpose & Runtime Boundaries
  { category: "Purpose & Runtime Boundaries", item: "Single-sentence purpose is clear", weight: 2 },
  { category: "Purpose & Runtime Boundaries", item: "Finishes within runtime / timeout limits", weight: 2 },
  { category: "Purpose & Runtime Boundaries", item: "State externalized (no local FS persistence)", weight: 2 },
  { category: "Purpose & Runtime Boundaries", item: "Retries are idempotent", weight: 2 },

  // Capabilities & Contracts
  { category: "Capabilities & Contracts", item: "Tools registered explicitly", weight: 2 },
  { category: "Capabilities & Contracts", item: "Typed request/response (zod) contract", weight: 2 },
  { category: "Capabilities & Contracts", item: "Inputs/outputs documented", weight: 1 },

  // Integration & Setup
  { category: "Integration & Setup", item: "Credentials via Secrets Manager (never hardcoded)", weight: 3 },
  { category: "Integration & Setup", item: ".env.example lists deploy variables", weight: 1 },
  { category: "Integration & Setup", item: "Clear 'configuration missing' errors", weight: 1 },
  { category: "Integration & Setup", item: "Integration UX rating recorded", weight: 1 },

  // Telemetry & Observability
  { category: "Telemetry & Observability", item: "Structured JSON logs", weight: 2 },
  { category: "Telemetry & Observability", item: "Tracing enabled", weight: 1 },
  { category: "Telemetry & Observability", item: "No secrets in logs", weight: 3 },
  { category: "Telemetry & Observability", item: "Metrics emitted", weight: 1 },

  // State & Memory
  { category: "State & Memory", item: "Durable conversation/state store", weight: 2 },
  { category: "State & Memory", item: "Unique key prefix", weight: 1 },
  { category: "State & Memory", item: "No in-memory state outside tests", weight: 2 },

  // Testing
  { category: "Testing", item: "Unit tests pass", weight: 2 },
  { category: "Testing", item: "Schema validation tested", weight: 1 },
  { category: "Testing", item: "End-to-end verification", weight: 2 },
  { category: "Testing", item: "Duplicate-delivery dedupe verified", weight: 1 },

  // Security
  { category: "Security", item: "Least-privilege IAM", weight: 3 },
  { category: "Security", item: "No hardcoded secrets", weight: 3 },
  { category: "Security", item: "Webhook signature verified", weight: 1 },

  // Documentation
  { category: "Documentation", item: "Profile explains what it does", weight: 1 },
  { category: "Documentation", item: "Explains how it works", weight: 1 },
  { category: "Documentation", item: "Install / reuse guidance present", weight: 2 },
];

export const QC_CATEGORIES = Array.from(
  new Set(QC_CHECKLIST.map((c) => c.category))
);
