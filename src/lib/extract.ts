/**
 * Heuristic extraction helpers used by the seed (and promotion) to derive
 * categories, capabilities, tools, integrations, and AWS services from an
 * agent's frontmatter + body text. Pure functions, deterministic.
 */

export type CapabilityKind =
  | "capability"
  | "tool"
  | "skill"
  | "integration"
  | "aws_service"
  | "internal_product"
  | "input"
  | "output"
  | "dependency";

export interface ExtractedCapability {
  kind: CapabilityKind;
  name: string;
  detail?: string;
}

// Known AWS services we look for in body/description.
const AWS_SERVICES: Array<[RegExp, string]> = [
  [/\bbedrock\b/i, "Amazon Bedrock"],
  [/\bdynamo\s?db\b/i, "DynamoDB"],
  [/\bstep functions?\b|distributed map/i, "Step Functions"],
  [/\blambda\b/i, "AWS Lambda"],
  [/\bglue\b/i, "AWS Glue"],
  [/\bopensearch\b/i, "Amazon OpenSearch"],
  [/\bs3\b|input_s3_uri/i, "Amazon S3"],
  [/\bsqs\b|queue/i, "Amazon SQS"],
  [/\bsecrets manager\b/i, "Secrets Manager"],
  [/\bsns\b/i, "Amazon SNS"],
  [/\bathena\b/i, "Amazon Athena"],
  [/\bcloudwatch\b/i, "CloudWatch"],
  [/\bsam\b|serverless application model/i, "AWS SAM"],
  [/\bcdk\b/i, "AWS CDK"],
];

// External integrations / tools / data sources.
const INTEGRATIONS: Array<[RegExp, string]> = [
  [/\basana\b/i, "Asana"],
  [/\blangsmith\b/i, "LangSmith"],
  [/\bfigma\b/i, "Figma"],
  [/\bgithub\b|git-backed|git\b/i, "GitHub"],
  [/\bneon\b/i, "Neon Postgres"],
  [/\bipfs\b/i, "IPFS"],
  [/\bor-tools\b|ortools/i, "OR-Tools"],
  [/\bpyspark\b|spark\b/i, "Apache Spark"],
  [/\bsunbiz\b/i, "Florida Sunbiz"],
  [/\bbbb\b/i, "BBB"],
  [/\btwilio\b/i, "Twilio"],
  [/\bsendgrid\b/i, "SendGrid"],
  [/\bslack\b/i, "Slack"],
  [/\bopenai\b/i, "OpenAI"],
  [/\bsqlite\b|libsql/i, "SQLite/libSQL"],
  [/\bzod\b/i, "Zod"],
  [/\bmcp\b|model context protocol/i, "MCP"],
];

const INTERNAL_PRODUCTS: Array<[RegExp, string]> = [
  [/\boracle-node\b/i, "oracle-node pipeline"],
  [/\belephant\b/i, "Elephant query DB"],
  [/\bcommunication service\b|communication runtime/i, "Communication Platform"],
  [/\btemplate (inventory|repository|management)\b/i, "Template Inventory"],
  [/\bquery db\b/i, "Query DB"],
];

const CATEGORY_RULES: Array<[RegExp, string]> = [
  [/\brag\b|retrieval|embedding|knowledge (base|library)/i, "RAG"],
  [/router|route to|which agent/i, "Platform/Infra"],
  [/figma|frontend|landing_page|payment_portal|responsive/i, "Frontend"],
  [/communication|audience|segmentation|template|messaging|sms|email/i, "Communication"],
  [/optimi|solver|or-tools|scoring|allocation/i, "Optimization"],
  [/report|dashboard|metric|analytics|summary/i, "Reporting"],
  [/ingest|dataset|public-data|harvest|onboard|etl|pipeline|batch/i, "Data/Ingestion"],
  [/marketing|campaign|growth/i, "Marketing"],
  [/marketplace|catalog|listing/i, "Marketplace"],
  [/review|guidelines|quality|engineering standards/i, "Quality/Review"],
];

export function inferCategory(text: string): string {
  for (const [re, cat] of CATEGORY_RULES) if (re.test(text)) return cat;
  return "Platform/Infra";
}

function dedupe(caps: ExtractedCapability[]): ExtractedCapability[] {
  const seen = new Set<string>();
  const out: ExtractedCapability[] = [];
  for (const c of caps) {
    const key = `${c.kind}:${c.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(c);
  }
  return out;
}

/**
 * Extract referenced skills from body text (markdown links / `skills/<name>/` mentions).
 */
function extractSkills(body: string): ExtractedCapability[] {
  const out: ExtractedCapability[] = [];
  const re = /skills\/([a-z0-9-]+)\//gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    out.push({ kind: "skill", name: m[1], detail: "Skill loaded from kit" });
  }
  return out;
}

/**
 * Derive a structured capability set from an agent's description + body.
 */
export function extractCapabilities(
  description: string,
  body: string,
  name: string
): ExtractedCapability[] {
  const text = `${description}\n${body}`;
  const caps: ExtractedCapability[] = [];

  // Skills referenced in the body.
  caps.push(...extractSkills(body));

  // AWS services.
  for (const [re, label] of AWS_SERVICES) {
    if (re.test(text)) caps.push({ kind: "aws_service", name: label });
  }
  // Integrations / tools / data sources.
  for (const [re, label] of INTEGRATIONS) {
    if (re.test(text)) caps.push({ kind: "integration", name: label });
  }
  // Internal products.
  for (const [re, label] of INTERNAL_PRODUCTS) {
    if (re.test(text)) caps.push({ kind: "internal_product", name: label });
  }

  // A couple of high-level capabilities derived from the first sentence of the description.
  const firstSentence = description.split(/(?<=\.)\s/)[0] ?? description;
  caps.push({
    kind: "capability",
    name: firstSentence.replace(/^Use proactively[^.]*\.?\s*/i, "").slice(0, 120) ||
      `${name} core capability`,
  });

  // Inputs / outputs — heuristic, plausible defaults augmented by signals.
  if (/input_s3_uri|s3 uri|intake contract|request|input contract/i.test(text)) {
    caps.push({ kind: "input", name: "Structured task request", detail: "Typed intake contract (validated)" });
  } else {
    caps.push({ kind: "input", name: "Natural-language task brief" });
  }
  if (/output contract|returns|deliverable|artifact|report/i.test(text)) {
    caps.push({ kind: "output", name: "Structured result artifact", detail: "Typed response payload" });
  } else {
    caps.push({ kind: "output", name: "Recommendation / decision summary" });
  }

  // A representative registered tool.
  caps.push({ kind: "tool", name: "filesystem.read", detail: "Reads repo files / skill playbooks" });

  return dedupe(caps);
}
