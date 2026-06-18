import {
  Wrench,
  Puzzle,
  Cloud,
  Boxes,
  Plug,
  ArrowDownToLine,
  ArrowUpFromLine,
  Network,
  Database,
  GitBranch,
  Layers,
} from "lucide-react";
import Link from "next/link";
import type { AgentCapability, AgentRelationship } from "@/db/schema";
import { CHECK_RESULT_META, titleCase, cn } from "@/lib/utils";

const KIND_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }>; tone: string }
> = {
  capability: { label: "Capabilities", icon: Layers, tone: "text-brand-600" },
  tool: { label: "Tools", icon: Wrench, tone: "text-slate-600" },
  skill: { label: "Skills", icon: Puzzle, tone: "text-indigo-600" },
  integration: { label: "Integrations", icon: Plug, tone: "text-sky-600" },
  aws_service: { label: "AWS Services", icon: Cloud, tone: "text-amber-600" },
  internal_product: { label: "Internal Products", icon: Boxes, tone: "text-emerald-600" },
  input: { label: "Inputs", icon: ArrowDownToLine, tone: "text-slate-600" },
  output: { label: "Outputs", icon: ArrowUpFromLine, tone: "text-slate-600" },
  dependency: { label: "Dependencies", icon: GitBranch, tone: "text-slate-600" },
};

const REL_META: Record<
  string,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  invokes: { label: "Invokes", icon: Network },
  depends_on: { label: "Depends on", icon: GitBranch },
  tool: { label: "Tool", icon: Wrench },
  data_source: { label: "Data source", icon: Database },
  mcp: { label: "MCP", icon: Plug },
  skill: { label: "Skill", icon: Puzzle },
};

export function CapabilityGroups({
  capabilities,
  only,
}: {
  capabilities: AgentCapability[];
  only?: string[];
}) {
  const kinds = only ?? [
    "capability",
    "skill",
    "tool",
    "integration",
    "aws_service",
    "internal_product",
  ];
  const groups = kinds
    .map((k) => ({ kind: k, items: capabilities.filter((c) => c.kind === k) }))
    .filter((g) => g.items.length > 0);

  if (groups.length === 0) {
    return <p className="text-xs text-muted">No capabilities declared yet.</p>;
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const meta = KIND_META[g.kind];
        const Icon = meta.icon;
        return (
          <div key={g.kind}>
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
              <Icon className={cn("h-3.5 w-3.5", meta.tone)} />
              {meta.label}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {g.items.map((it) => (
                <span
                  key={it.id}
                  title={it.detail ?? undefined}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-2 py-1 text-xs text-slate-700"
                >
                  {it.name}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function IoLists({ capabilities }: { capabilities: AgentCapability[] }) {
  const inputs = capabilities.filter((c) => c.kind === "input");
  const outputs = capabilities.filter((c) => c.kind === "output");
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <IoColumn title="Inputs" tone="text-slate-600" items={inputs} icon={ArrowDownToLine} />
      <IoColumn title="Outputs" tone="text-emerald-600" items={outputs} icon={ArrowUpFromLine} />
    </div>
  );
}

function IoColumn({
  title,
  items,
  icon: Icon,
  tone,
}: {
  title: string;
  items: AgentCapability[];
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        <Icon className={cn("h-3.5 w-3.5", tone)} />
        {title}
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-muted">None declared.</p>
      ) : (
        <ul className="space-y-1.5">
          {items.map((it) => (
            <li key={it.id} className="text-xs text-slate-700">
              <span className="font-medium">{it.name}</span>
              {it.detail ? <span className="text-muted"> — {it.detail}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function RelationshipList({
  relationships,
  agentSlugById,
}: {
  relationships: AgentRelationship[];
  agentSlugById: Map<string, { slug: string; name: string }>;
}) {
  if (relationships.length === 0) {
    return <p className="text-xs text-muted">No dependencies or connections declared.</p>;
  }
  return (
    <div className="space-y-2">
      {relationships.map((r) => {
        const meta = REL_META[r.relationshipType] ?? {
          label: titleCase(r.relationshipType),
          icon: Network,
        };
        const Icon = meta.icon;
        const target = r.toAgentId ? agentSlugById.get(r.toAgentId) : undefined;
        return (
          <div
            key={r.id}
            className="flex items-center gap-3 rounded-lg border border-line bg-white px-3 py-2"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-slate-500">
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                  {meta.label}
                </span>
                {target ? (
                  <Link
                    href={`/registry/${target.slug}`}
                    className="font-medium text-ink hover:text-brand-600"
                  >
                    {target.name}
                  </Link>
                ) : (
                  <span className="font-medium text-ink">{r.targetName}</span>
                )}
              </div>
              {r.detail ? <p className="text-[11px] text-muted">{r.detail}</p> : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CheckChecklist({
  checks,
}: {
  checks: { id: string; category: string; item: string; result: string; note: string | null }[];
}) {
  const byCategory = new Map<string, typeof checks>();
  for (const c of checks) {
    if (!byCategory.has(c.category)) byCategory.set(c.category, []);
    byCategory.get(c.category)!.push(c);
  }
  return (
    <div className="space-y-4">
      {Array.from(byCategory.entries()).map(([category, items]) => {
        const passCount = items.filter((i) => i.result === "pass" || i.result === "na").length;
        return (
          <div key={category}>
            <div className="mb-1.5 flex items-center justify-between">
              <h4 className="text-xs font-semibold text-ink">{category}</h4>
              <span className="text-[11px] tabular text-muted">
                {passCount}/{items.length}
              </span>
            </div>
            <div className="divide-y divide-line/70 rounded-lg border border-line">
              {items.map((c) => {
                const m = CHECK_RESULT_META[c.result] ?? CHECK_RESULT_META.na;
                return (
                  <div key={c.id} className="flex items-start gap-2.5 px-3 py-2">
                    <span className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", m.dot)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-700">{c.item}</span>
                        <span className={cn("shrink-0 text-[11px] font-medium", m.classes)}>
                          {m.label}
                        </span>
                      </div>
                      {c.note ? (
                        <p className="mt-0.5 text-[11px] text-muted">{c.note}</p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
