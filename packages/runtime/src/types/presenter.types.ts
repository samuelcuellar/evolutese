// --------------------------------------------------------------------------
// Presenter Types — shared contract for runtime result presentation
// Any consumer of @evolutese/runtime can implement IPresenter
// to override how execution results are surfaced (web form, JSON-API, PDF, CLI, etc.)
// --------------------------------------------------------------------------

export interface ViewDescriptorField {
  name: string;
  label: string;
  type: string;
  required?: boolean;
  hint?: string;
  section?: string;
  order?: number;
  component?: string;
  /** For array-typed fields: nested sub-field definitions (columns) */
  items?: ViewDescriptorField[];
  /** For object-typed fields: nested sub-field definitions */
  fields?: ViewDescriptorField[];
}

export interface ViewDescriptor {
  title?: string;
  fields: ViewDescriptorField[];
}

export type PreferredView = "form" | "table";

export interface PresentationResult {
  status: "unknown" | "incomplete" | "ready" | "complete";
  view: {
    intent: string;
    missing: string[];
    values: unknown;
    schema: Record<string, unknown>;
    viewDescriptor: ViewDescriptor;
    preferredView: PreferredView;
    executionId?: string;
    nextAction?: string | null;
    /** User-facing suggested action (e.g. 'finalize_invoice') derived from agent config next_action */
    suggestedAction?: { id: string; label: string } | null;
    rows?: unknown[];
    message?: string;
  };
}

/**
 * IPresenter — pluggable presentation layer for the EvoluteSe runtime.
 *
 * The default implementation (`RuntimePresenter`) renders web-oriented views
 * (form / table). Implement this interface to produce any other output shape —
 * JSON-API, Markdown, PDF metadata, CLI output, etc. — and pass it to
 * `CoreRuntimeDependencies.presenter`.
 */
export interface IPresenter {
  presentUnknownIntent(): PresentationResult;

  presentError(
    intentType: string,
    error: Error | string,
    executionId?: string,
    payload?: unknown
  ): PresentationResult;

  presentIncomplete(
    executionId: string,
    intent: { type: string; params: Record<string, unknown> },
    missing: string[],
    schema: unknown | null
  ): Promise<PresentationResult>;

  presentExecutionResult(
    executionId: string,
    intent: { type: string; params: Record<string, unknown> },
    result: unknown,
    schemaSource: unknown | null,
    outputSchemaSource?: unknown
  ): Promise<PresentationResult>;
}
