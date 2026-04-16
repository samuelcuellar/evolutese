import type { DynamicViewSchema } from "../views/types";

export type ViewMode = "document" | "form" | "table" | "json";

export interface FieldDescriptor {
  name: string;
  label: string;
  type: string;
  required?: boolean;
  hint?: string;
  description?: string;
  section?: string;
  order?: number;
  component?: string;
  items?: FieldDescriptor[];
  fields?: FieldDescriptor[];
}

export interface ViewDescriptor {
  title?: string;
  description?: string;
  fields: FieldDescriptor[];
  values?: Record<string, any>;
  rows?: Array<Record<string, any>>;
  content?: any;
}

export interface LegacyViewObject {
  type: "text" | "table" | "form";
  title?: string;
  content?: string;
  fields?: string[];
  rows?: any[];
  isHtml?: boolean;
}

export type SemanticField = {
  type?: string;
  label?: string;
  required?: boolean;
  description?: string;
  hint?: string;
};

export interface SemanticViewObject {
  intent: string;
  missing: string[];
  schema: Record<string, SemanticField> | DynamicViewSchema;
  values?: Record<string, any>;
  model?: Record<string, any>;
  rows?: Array<Record<string, any>>;
  content?: any;
  preferredView?: ViewMode;
  viewDescriptor?: ViewDescriptor;
  nextAction?: string | null;
  suggestedAction?: { id: string; label: string } | null;
}

export type ViewObject = LegacyViewObject | SemanticViewObject;

export function isSemanticViewObject(view: ViewObject): view is SemanticViewObject {
  return (
    typeof view === "object" &&
    view !== null &&
    "intent" in view &&
    "schema" in view
  );
}

export const VIEW_MODE_STORAGE_KEY = "evolutese.view.mode";

const ALLOWED_VIEW_MODES: ViewMode[] = ["form", "table", "json", "document"];

export function isViewMode(value: unknown): value is ViewMode {
  return typeof value === "string" && ALLOWED_VIEW_MODES.includes(value as ViewMode);
}

export function getStoredViewMode(): ViewMode | undefined {
  if (typeof window === "undefined") return undefined;
  const stored = window.localStorage.getItem(VIEW_MODE_STORAGE_KEY);
  return isViewMode(stored) ? (stored as ViewMode) : undefined;
}

export function setStoredViewMode(mode: ViewMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
}
