"use client";

import { useState } from "react";
import { Copy, Check, Terminal } from "lucide-react";

export function CodeBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-slate-900">
      {label ? (
        <div className="flex items-center justify-between border-b border-slate-700/60 px-3 py-1.5">
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
            <Terminal className="h-3 w-3" />
            {label}
          </span>
          <button
            onClick={() => {
              navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
      ) : null}
      <pre className="overflow-x-auto px-3 py-2.5 text-[12.5px] leading-relaxed text-slate-100">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}
