import { useEffect } from "react";
import type { ViewMode } from "../../types/view";
import { VIEW_MODE_STORAGE_KEY } from "../../types/view";

interface ViewSelectorProps {
  mode: ViewMode;
  onChange: (mode: ViewMode) => void;
}

const MODES: ViewMode[] = ["form", "table", "json", "document"];

const LABELS: Record<ViewMode, string> = {
  form: "Form",
  table: "Table",
  json: "JSON",
  document: "Document",
};

export function ViewSelector({ mode, onChange }: ViewSelectorProps) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
  }, [mode]);

  return (
    <label className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
      View mode
      <select
        className="rounded-md border border-slate-300 bg-white px-3 py-1 text-sm text-slate-900 shadow-sm outline-none transition focus:border-slate-500 focus:ring focus:ring-slate-300/60 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-slate-400 dark:focus:ring-slate-500/40"
        value={mode}
        onChange={(event) => onChange(event.target.value as ViewMode)}
      >
        {MODES.map((option) => (
          <option key={option} value={option}>
            {LABELS[option]}
          </option>
        ))}
      </select>
    </label>
  );
}

export default ViewSelector;
