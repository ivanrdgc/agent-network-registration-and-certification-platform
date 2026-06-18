"use client";

import { usePathname } from "next/navigation";
import { CircleUser } from "lucide-react";

const TITLES: Array<[RegExp, string, string]> = [
  [/^\/$/, "Dashboard", "Network health, certification status, and activity"],
  [/^\/registry\/[^/]+$/, "Agent Profile", "Capabilities, dependencies, certification & usage"],
  [/^\/registry$/, "Registry", "The system of record for every agent"],
  [/^\/discovery$/, "Discovery", "Scan GitHub sources and promote agents"],
  [/^\/certification\/[^/]+$/, "Review Workspace", "Certification review and decision"],
  [/^\/certification$/, "Certification", "Review queue and recent decisions"],
  [/^\/marketplace\/[^/]+$/, "Marketplace Listing", "Reuse a certified agent"],
  [/^\/marketplace$/, "Marketplace", "Certified, published agents ready to reuse"],
];

export function Topbar() {
  const pathname = usePathname();
  const match = TITLES.find(([re]) => re.test(pathname));
  const title = match?.[1] ?? "Agent Network";
  const subtitle = match?.[2] ?? "";

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-line bg-white/80 px-8 backdrop-blur">
      <div>
        <h1 className="text-[15px] font-semibold leading-tight text-ink">{title}</h1>
        {subtitle ? <p className="text-xs text-muted">{subtitle}</p> : null}
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 sm:inline-flex">
          Live · connected to GitHub
        </span>
        <div className="flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3">
          <CircleUser className="h-6 w-6 text-slate-400" />
          <span className="text-xs font-medium text-slate-600">Platform Ops</span>
        </div>
      </div>
    </header>
  );
}
