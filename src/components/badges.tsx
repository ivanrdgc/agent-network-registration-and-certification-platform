import {
  lifecycleMeta,
  CERT_STATUS_META,
  CHECK_RESULT_META,
  cn,
} from "@/lib/utils";

export function StatusBadge({
  status,
  size = "sm",
}: {
  status: string;
  size?: "sm" | "xs";
}) {
  const m = lifecycleMeta(status);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border font-medium",
        m.classes,
        size === "xs" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

export function CertBadge({ status }: { status: string }) {
  const m = CERT_STATUS_META[status] ?? {
    label: status,
    classes: "bg-slate-100 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        m.classes
      )}
    >
      {m.label}
    </span>
  );
}

export function CheckResult({ result }: { result: string }) {
  const m = CHECK_RESULT_META[result] ?? CHECK_RESULT_META.na;
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", m.classes)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}

export function Pill({
  children,
  tone = "default",
}: {
  children: React.ReactNode;
  tone?: "default" | "brand" | "accent" | "muted";
}) {
  const tones: Record<string, string> = {
    default: "bg-slate-100 text-slate-700 border-slate-200",
    brand: "bg-brand-50 text-brand-700 border-brand-100",
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
    muted: "bg-slate-50 text-slate-500 border-slate-200",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
        tones[tone]
      )}
    >
      {children}
    </span>
  );
}
