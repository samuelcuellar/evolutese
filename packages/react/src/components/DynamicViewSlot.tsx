import { useCallback, useEffect, useMemo, useState } from "react";
import { useEvolutese } from "../providers/EvoluteseProvider";
import { useEvoluteseAction } from "../hooks/useEvoluteseAction";
import TableView from "../views/TableView";
import TextView from "../views/TextView";
import SettingsView from "../views/SettingsView";
import TableRenderer from "../views/modes/TableRenderer";
import { SuccessCard } from "../views/modes/SuccessCard";
import type { SuggestionChip } from "../views/modes/SuccessCard";

import ViewSelector from "../views/modes/ViewSelector";
import JsonRenderer from "../views/modes/JsonRenderer";
import DocumentRenderer from "../views/modes/DocumentRenderer";
import { ViewBuilder } from "../views";
import type { DynamicFieldSchema, DynamicViewSchema } from "../views";
import type {
  ViewDescriptor,
  ViewObject,
  SemanticViewObject,
  LegacyViewObject,
  ViewMode,
  SemanticField,
} from "../types/view";
import { getStoredViewMode, isSemanticViewObject, isViewMode, setStoredViewMode } from "../types/view";

function isDynamicSchema(schema: unknown): schema is DynamicViewSchema {
  if (!schema || typeof schema !== "object") return false;
  const candidate = schema as DynamicViewSchema;
  if (Array.isArray(candidate.fields)) return true;
  if (candidate.type === "array") return true;
  if (candidate.view && typeof candidate.view === "object") return true;
  return false;
}

function descriptorFieldToDynamic(field: ViewDescriptor["fields"][number]): DynamicFieldSchema {
  const base: DynamicFieldSchema = {
    name: field.name,
    label: field.label ?? field.name,
    type: (field.type as DynamicFieldSchema["type"]) ?? "string",
    description: field.description ?? field.hint,
    required: field.required,
  };

  // For array fields, provide column definitions from the raw schema if available
  // This allows EditableTable to know what columns to render
  if (field.type === "array" && field.items) {
    base.items = field.items as any;
  }

  // For object fields, support recursive mapping
  if (field.type === "object" && field.fields) {
    base.fields = field.fields.map(descriptorFieldToDynamic);
  }

  return base;
}

function semanticFieldToDynamic(name: string, meta?: SemanticField): DynamicFieldSchema {
  return {
    name,
    label: meta?.label ?? name,
    type: (meta?.type as DynamicFieldSchema["type"]) ?? "string",
    description: meta?.description ?? meta?.hint,
    required: meta?.required,
  };
}

function normalizeSchema(
  schemaInput: SemanticViewObject["schema"],
  descriptor: ViewDescriptor,
  intent: string
): DynamicViewSchema {
  if (isDynamicSchema(schemaInput)) {
    const dynamicSchema = schemaInput as DynamicViewSchema;
    return {
      ...dynamicSchema,
      title: dynamicSchema.title ?? descriptor.title ?? intent,
    };
  }

  // Prefer view descriptor as it contains full nested fields and UI annotations
  if (descriptor?.fields && descriptor.fields.length > 0) {
    return {
      title: descriptor.title ?? intent,
      type: "object",
      fields: descriptor.fields.map(descriptorFieldToDynamic),
    };
  }

  const record =
    schemaInput && typeof schemaInput === "object" && !Array.isArray(schemaInput)
      ? (schemaInput as Record<string, SemanticField>)
      : undefined;
  if (record && Object.keys(record).length > 0) {
    return {
      title: descriptor.title ?? intent,
      type: "object",
      fields: Object.entries(record).map(([name, meta]) => semanticFieldToDynamic(name, meta)),
    };
  }

  return {
    title: descriptor.title ?? intent,
    type: "object",
    fields: [],
  };
}

function SemanticViewRenderer({ semanticView, onViewChange, onActionComplete }: {
  semanticView: SemanticViewObject;
  onViewChange?: (view: ViewObject | null) => void;
  onActionComplete?: (label: string, data: Record<string, any>) => void;
}) {
  const { executeAction, getAgentConfig, tenantId } = useEvolutese();
  const { execute: defaultExecute } = useEvoluteseAction();
  const doExecute = executeAction || defaultExecute;

  const preferredMode = semanticView.preferredView;
  const nextActionId = semanticView.nextAction || null;
  const suggestedAction = semanticView.suggestedAction || null;

  const [submitState, setSubmitState] = useState<"idle" | "saving" | "success" | "error">("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [actionState, setActionState] = useState<"idle" | "running" | "success" | "error">("idle");
  const [actionError, setActionError] = useState<string | null>(null);
  // When a suggested action completes with no meaningful view, store its label + data here
  const [completedAction, setCompletedAction] = useState<{ label: string; data: Record<string, any> } | null>(null);
  // Agent intent suggestions shown as chips on the SuccessCard
  const [suggestions, setSuggestions] = useState<SuggestionChip[]>([]);

  const sanitizedPreferred = useMemo<ViewMode | undefined>(() => {
    if (!preferredMode) return undefined;
    return isViewMode(preferredMode) ? preferredMode : undefined;
  }, [preferredMode]);

  const resolveInitialMode = useCallback((): ViewMode => {
    const stored = getStoredViewMode();
    if (sanitizedPreferred) return sanitizedPreferred;
    if (stored) return stored;
    return "form";
  }, [sanitizedPreferred]);

  const [mode, setMode] = useState<ViewMode>(resolveInitialMode);

  const initialModel = useMemo(
    () => semanticView.values ?? semanticView.model ?? {},
    [semanticView.intent, semanticView.model, semanticView.values]
  );
  const [values, setValues] = useState<Record<string, any>>(initialModel);

  useEffect(() => {
    setValues(initialModel);
    
    // Reset action state when the semantic view changes (e.g. from sidebar navigation)
    setCompletedAction(null);
    setActionState("idle");
    setActionError(null);
    setSuggestions([]);
  }, [initialModel, semanticView.intent]);

  useEffect(() => {
    setMode(resolveInitialMode());
  }, [resolveInitialMode, semanticView.intent]);

  const agentDescriptor = semanticView.viewDescriptor;
  const agentFields = agentDescriptor?.fields;
  const agentTitle = agentDescriptor?.title;
  const agentDescription = agentDescriptor?.description;
  const agentRows = agentDescriptor?.rows;
  const agentContent = agentDescriptor?.content ?? semanticView.content;
  const initialRows = useMemo(
    () => agentRows ?? semanticView.rows ?? [],
    [agentRows, semanticView.rows]
  );
  const [rows, setRows] = useState<Array<Record<string, any>>>(initialRows);

  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);

  const rawFields = useMemo(() => {
    if (agentFields && Array.isArray(agentFields) && agentFields.length > 0) {
      return agentFields.map((field) => ({
        ...field,
        label: field.label ?? field.name,
        type: field.type ?? "string",
      }));
    }
    const schemaEntries =
      semanticView.schema && !isDynamicSchema(semanticView.schema)
        ? Object.entries(semanticView.schema)
        : [];
    if (schemaEntries.length === 0) return [];
    return schemaEntries.map(([name, meta]) => ({
      name,
      label: meta?.label ?? name,
      type: meta?.type ?? "string",
      required: meta?.required ?? false,
      hint: meta?.hint,
      description: meta?.description,
    }));
  }, [agentFields, semanticView.schema]);

  const fields = useMemo(() => {
    const base = rawFields;
    const seen = new Set(base.map((f) => f.name));

    // Fix: If initialModel is an array (e.g. table rows), do not treat indices "0", "1" as fields.
    const modelToScan = Array.isArray(initialModel) ? {} : (initialModel ?? {});

    const extraKeys = Object.keys(modelToScan).filter((name) => !seen.has(name));
    const extraFields = extraKeys.map((name) => {
      const v = modelToScan?.[name];
      const type = Array.isArray(v)
        ? "array"
        : v !== null && typeof v === "object"
        ? "object"
        : typeof v === "number"
        ? "number"
        : "string";
      return { name, label: name, type };
    });
    return [...base, ...extraFields];
  }, [initialModel, rawFields]);

  const descriptor: ViewDescriptor = useMemo(
    () => ({
      title: agentTitle ?? semanticView.intent,
      description: agentDescription,
      fields,
      values,
      rows: agentRows ?? semanticView.rows,
      content: agentContent,
    }),
    [agentContent, agentDescription, agentRows, fields, semanticView.intent, semanticView.rows, values]
  );

  const dynamicSchema = useMemo(
    () => normalizeSchema(semanticView.schema, descriptor, semanticView.intent),
    [descriptor, semanticView.intent, semanticView.schema]
  );

  const handleValuesChange = useCallback((nextValues: Record<string, any>) => {
    setValues(nextValues);
  }, []);

  const handleStructuredChange = useCallback(
    (payload: any) => {
      if (Array.isArray(payload)) {
        setRows(payload);
        return;
      }
      handleValuesChange(payload ?? {});
    },
    [handleValuesChange]
  );

  const handleStructuredSubmit = useCallback(
    async (payload: any) => {
      handleStructuredChange(payload);

      // Relaxed check: allow submit if we have an intent, even if nextActionId is missing (intent can act as action)
      if (typeof payload !== "object" || payload === null) {
        return;
      }

      setSubmitState("saving");
      setSubmitError(null);
      try {
        const data = await doExecute({
          intent: semanticView.intent,
          action: nextActionId,
          values: payload,
          tenant_id: tenantId,
        });

        if (data?.view && onViewChange) {
          // Success! Transition to the new view (Frictionless flow)
          onViewChange(data.view);
        } else {
          setSubmitState("success");
          setTimeout(() => setSubmitState("idle"), 2000);
        }
      } catch (error: any) {
        console.error(error);
        setSubmitError(error?.message || "Failed to save changes");
        setSubmitState("error");
      }
    },
    [handleStructuredChange, nextActionId, semanticView.intent]
  );

  const handleModeChange = useCallback(
    (nextMode: ViewMode) => {
      setMode(nextMode);
      setStoredViewMode(nextMode);
    },
    []
  );

  const tableRows = rows;


  const structuredData =
    dynamicSchema.type === "array" || dynamicSchema.view?.type === "chart" ? tableRows : values;

  const renderContent = () => {

    // When a suggested action completed with no meaningful result, show a premium success card
    if (completedAction) {
      return (
        <SuccessCard
          actionLabel={completedAction.label}
          values={completedAction.data}
          suggestions={suggestions}
          onSuggestion={(intentId) => {
            // Dispatch the chosen intent and transition to its view
            doExecute({
              intent: intentId,
              values: {},
              tenant_id: tenantId,
            }).then((data) => {
              if (data?.view && onViewChange) {
                setSuggestions([]);
                setCompletedAction(null);
                setActionState("idle");
                onViewChange(data.view);
              }
            }).catch(console.error);
          }}
        />
      );
    }


    if (mode === "table") {
      return (
        <TableRenderer
          descriptor={descriptor}
          rows={tableRows}
          onChange={handleValuesChange}
          onEdit={handleValuesChange}
        />
      );
    }

    if (mode === "json") {
      return (
        <JsonRenderer
          schema={dynamicSchema}
          descriptor={descriptor}
          values={values}
          rows={tableRows}
          raw={semanticView}
        />
      );
    }

    if (mode === "document") {
      return <DocumentRenderer descriptor={descriptor} values={values} />;
    }

    return (
      <div className="space-y-2">
        <ViewBuilder
          schema={dynamicSchema}
          data={structuredData}
          onChange={handleStructuredChange}
          onSubmit={handleStructuredSubmit}
        />
        {submitState === "saving" && (
          <p className="text-sm text-slate-500">Saving...</p>
        )}
        {submitState === "success" && (
          <p className="text-sm text-emerald-600">Saved.</p>
        )}
        {submitState === "error" && submitError && (
          <p className="text-sm text-rose-600">{submitError}</p>
        )}
      </div>
    );
  };

  const handleSuggestedAction = useCallback(async () => {
    if (!suggestedAction) return;
    setActionState("running");
    setActionError(null);
    try {
      // The API splits `action` on "." to get agentId + actionId so we must send a fully-qualified ID.
      // Extract the agent prefix from the current intent (e.g. "invoice.draft_invoice" → "invoice")
      const agentPrefix = semanticView.intent.split(".")[0];
      const qualifiedAction = suggestedAction.id.includes(".")
        ? suggestedAction.id
        : `${agentPrefix}.${suggestedAction.id}`;

      // The next intent may expect values wrapped under a specific key (e.g. finalize_invoice expects { draft: <invoice> }).
      // Detect this by checking if the suggestedAction.id exists in viewDescriptor fields context.
      // Simple heuristic: if the action id's schema requires a single object key, wrap values under it.
      // For now use the known convention: the key name equals the source intent's last segment (e.g. "draft_invoice" → "draft").
      const sourceIntentSegment = semanticView.intent.split(".").pop() ?? "";
      // "draft_invoice" → "draft", "create_order" → "create" etc.
      const wrapKey = sourceIntentSegment.split("_")[0];
      const payload = { [wrapKey]: values };

      const data = await doExecute({
        intent: semanticView.intent,
        action: qualifiedAction,
        values: payload,
        tenant_id: tenantId,
      });

      // A result is "meaningful" if it carries field values or a schema
      const resultView = data?.view;
      const hasMeaningfulView =
        resultView &&
        (Object.keys(resultView.values ?? {}).length > 0 ||
          Object.keys(resultView.schema ?? {}).length > 0);

      if (hasMeaningfulView && onViewChange) {
        onViewChange(resultView);
      } else {
        // Show in-canvas success confirmation with agent intent chips
        const submittedData = payload[wrapKey] ?? payload;
        setCompletedAction({ label: suggestedAction.label, data: submittedData });
        setActionState("success");
        // Notify parent so it can inject a chat message
        onActionComplete?.(suggestedAction.label, submittedData);

        // Fetch agent intents to populate suggestion chips
        const agentId = semanticView.intent.split(".")[0];
        try {
          const agentDetails = getAgentConfig ? await getAgentConfig(agentId) : null;
          const intents: SuggestionChip[] = Object.entries(agentDetails?.intents ?? {}).map(
            ([id, intent]: [string, any]) => ({
              intentId: `${agentId}.${id}`,
              label: intent.label ?? intent.name ?? id,
              description: intent.description,
            })
          );
          setSuggestions(intents);
        } catch {
          // If fetch fails, no chips shown — not critical
        }
      }
    } catch (err: any) {
      setActionError(err?.message || "Failed to execute action");
      setActionState("error");
    }
  }, [onViewChange, semanticView.intent, suggestedAction, values]);

  return (
    <div className="flex h-full w-full flex-col gap-4 overflow-auto p-4 md:p-8">
      {!completedAction && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{descriptor.title}</h2>
            {descriptor.description ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">{descriptor.description}</p>
            ) : null}
          </div>
          <ViewSelector mode={mode} onChange={handleModeChange} />
        </div>
      )}

      {renderContent()}

      {/* Suggested action — compact pill aligned to the right, does not cover content */}
      {suggestedAction && mode !== "json" && mode !== "table" && !completedAction && (
        <div className="flex items-center justify-end gap-3 pt-2">
          {actionState === "error" && actionError && (
            <p className="text-sm text-rose-600 dark:text-rose-400">{actionError}</p>
          )}
          {actionState === "success" && (
            <p className="text-sm text-emerald-600 dark:text-emerald-400">Done!</p>
          )}
          <button
            type="button"
            disabled={actionState === "running" || actionState === "success"}
            onClick={handleSuggestedAction}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-md transition hover:opacity-90 disabled:opacity-60"
          >
            {actionState === "running" && (
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent dark:border-primary-foreground dark:border-t-transparent" />
            )}
            {actionState === "success" ? "✓ Done" : suggestedAction.label}
          </button>
        </div>
      )}
    </div>
  );
}



export default function DynamicViewSlot({
  view,
  onQuickCommand,
  onViewChange,
  onActionComplete,
  quickCommands,
}: {
  view:
  | ViewObject
  | {
    type: "settings";
    dark: boolean;
    leftWidth: number;
    rightWidth: number;
    onToggleTheme: () => void;
    onLeftWidthChange: (n: number) => void;
    onRightWidthChange: (n: number) => void;
    onReset: () => void;
  }
  | null;
  onQuickCommand?: (text: string) => void;
  onViewChange?: (view: ViewObject | null) => void;
  /** Called when a suggested action completes. Use to inject a message into the chat. */
  onActionComplete?: (label: string, data: Record<string, any>) => void;
  /** Quick command chips shown on the empty state. Derived from agent intents in the host app. */
  quickCommands?: string[];
}) {
  const { demoMode } = useEvolutese();

  if (!view)
    return (
      <div className="flex items-center justify-center h-full w-full py-4">
        <div className="max-w-4xl md:max-w-5xl w-full mx-auto text-center space-y-6 bg-white/40 dark:bg-zinc-900/40 backdrop-blur-sm border border-gray-100/30 dark:border-zinc-800/30 rounded-xl p-10 shadow-lg shadow-gray-100/20 dark:shadow-black/10">
          <h3 className="text-xl font-semibold text-gray-800 dark:text-zinc-100">Welcome to Evolutese</h3>
          {demoMode ? (
            <div className="space-y-1">
              <p className="text-base font-medium text-primary">Intent-driven UI generation (Preview)</p>
              <p className="text-base text-gray-600 dark:text-gray-300">Explore example intents and dynamic interfaces.</p>
            </div>
          ) : (
            <p className="text-base text-gray-600 dark:text-gray-300">What's next?</p>
          )}
          {quickCommands && quickCommands.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-center">
              {quickCommands.map((t) => (
                <button
                  key={t}
                  onClick={() => onQuickCommand?.(t)}
                  className="px-4 py-2 rounded-xl border border-gray-100/30 dark:border-gray-700/30 bg-white/30 dark:bg-gray-800/30 text-gray-700 dark:text-gray-200 text-base hover:bg-white/50 dark:hover:bg-gray-700/50 active:bg-white/60 dark:active:bg-gray-600/60 transition-all hover:shadow-md"
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <p className="text-xs text-gray-400">Tip: Enter to send - Shift+Enter adds a new line</p>
        </div>
      </div>
    );

  if (
    typeof view === "object" &&
    view !== null &&
    "type" in view &&
    view.type === "settings"
  ) {
    return (
      <SettingsView
        dark={view.dark}
        onToggleTheme={view.onToggleTheme}
        leftWidth={view.leftWidth}
        rightWidth={view.rightWidth}
        onLeftWidthChange={view.onLeftWidthChange}
        onRightWidthChange={view.onRightWidthChange}
        onReset={view.onReset}
      />
    );
  }

  if (isSemanticViewObject(view as ViewObject)) {
    return <SemanticViewRenderer semanticView={view as SemanticViewObject} onViewChange={onViewChange} onActionComplete={onActionComplete} />;
  }

  const legacyView = view as LegacyViewObject;
  switch (legacyView.type) {
    case "table":
      return <TableView data={legacyView} />;
    case "text":
      return <TextView content={legacyView.content || ""} isHtml={legacyView.isHtml} title={legacyView.title} />;
    default:
      return <div className="text-gray-400">Unknown view type</div>;
  }
}
