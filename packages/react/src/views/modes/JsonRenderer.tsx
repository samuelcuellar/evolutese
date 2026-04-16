import { useMemo } from "react";
import type { DynamicViewSchema } from "../types";
import type { ViewDescriptor } from "../../types/view";

interface JsonRendererProps {
  schema?: DynamicViewSchema | null;
  descriptor?: ViewDescriptor | null;
  values?: Record<string, any>;
  rows?: Array<Record<string, any>>;
  raw?: unknown;
}

export function JsonRenderer({ schema, descriptor, values, rows, raw }: JsonRendererProps) {
  const payload = useMemo(
    () => ({
      schema,
      descriptor,
      values,
      rows,
      raw,
      timestamp: new Date().toISOString(),
    }),
    [schema, descriptor, values, rows, raw]
  );

  return (
    <div className="rounded-3xl border border-dashed border-zinc-300 bg-zinc-50 p-4 text-left text-xs text-zinc-800 shadow-inner dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">JSON Debug View</h3>
        <span className="text-[10px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Read-only</span>
      </div>
      <pre className="max-h-[480px] overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-white/70 p-4 font-mono text-[11px] leading-relaxed text-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-200">
        {JSON.stringify(payload, null, 2)}
      </pre>
    </div>
  );
}

export default JsonRenderer;
