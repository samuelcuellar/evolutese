import { AgentResolver, getAgentResolver } from "../utils/AgentResolver";
import { buildDescriptor } from "./ViewDescriptor";
import {
  AgentDescribeResult,
  jsonSchemaToDescribe,
  logger,
  type IPresenter,
  type PresentationResult,
  type PreferredView,
  type ViewDescriptor,
} from "../shared/index";

export type { PreferredView, PresentationResult, ViewDescriptor };

export interface PresenterOptions {
  agentResolver?: AgentResolver;
}

/**
 * RuntimePresenter — default IPresenter implementation.
 *
 * Produces web-oriented views (form / table) by reading the agent catalog
 * schema and result shape. Override by injecting a custom IPresenter into
 * CoreRuntimeDependencies.presenter.
 */
export class RuntimePresenter implements IPresenter {
  private _agentResolver?: AgentResolver;
  private options: PresenterOptions;

  constructor(options: PresenterOptions = {}) {
    this.options = options;
  }

  private get agentResolver(): AgentResolver {
    if (!this._agentResolver) {
      this._agentResolver = this.options.agentResolver ?? getAgentResolver();
    }
    return this._agentResolver;
  }

  presentUnknownIntent(): PresentationResult {
    return {
      status: "unknown",
      view: {
        intent: "unknown",
        missing: [],
        schema: {},
        values: {},
        viewDescriptor: { fields: [] },
        preferredView: "form",
      },
    };
  }

  presentError(
    intentType: string,
    error: Error | string,
    executionId?: string,
    payload?: unknown
  ): PresentationResult {
    return {
      status: "ready",
      view: {
        intent: intentType,
        missing: [],
        values: payload || {},
        schema: {},
        viewDescriptor: { fields: [] },
        preferredView: "form",
        executionId,
        message: typeof error === "string" ? error : error.message,
      },
    };
  }

  async presentIncomplete(
    executionId: string,
    intent: { type: string; params: Record<string, unknown> },
    missing: string[],
    schema: AgentDescribeResult | null
  ): Promise<PresentationResult> {
    const [agentId, intentId] = intent.type.split(".");
    const preferredView = await this.resolvePreferredView(agentId, intentId);

    const titleized = intentId
      ? intentId.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
      : intent.type;
    const descriptor = this.extractSchema(schema, titleized);

    return {
      status: "incomplete",
      view: {
        intent: intent.type,
        missing,
        values: intent.params,
        schema: this.describeToRecord(descriptor),
        viewDescriptor: descriptor,
        preferredView,
        executionId,
      },
    };
  }

  async presentExecutionResult(
    executionId: string,
    intent: { type: string; params: Record<string, unknown> },
    result: unknown,
    schemaSource: AgentDescribeResult | null,
    outputSchemaSource: unknown = null
  ): Promise<PresentationResult> {
    const [agentId, intentId] = intent.type.split(".");
    const preferredView = await this.resolvePreferredView(agentId, intentId);

    const titleized = intentId
      ? intentId.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")
      : intent.type;

    const typedResult = result as Record<string, unknown> | null;
    const viewTitle =
      typedResult && typeof typedResult === "object" && typedResult.title
        ? String(typedResult.title)
        : titleized;

    let descriptor: ViewDescriptor;
    logger.debug("[RuntimePresenter] Presenting execution result", {
      executionId,
      outputSchemaSource: !!outputSchemaSource,
      resultKeys: typedResult ? Object.keys(typedResult) : [],
    });

    if (outputSchemaSource) {
      const agentConfig = await this.agentResolver.getAgentConfig(agentId);
      const intentConfig = agentConfig?.intents.get(intentId || "");
      const description = intentConfig?.description ?? agentConfig?.description;

      const built = jsonSchemaToDescribe(
        intent.type,
        outputSchemaSource as Record<string, unknown>,
        description,
        "agent_output"
      );
      descriptor = this.extractSchema(built || schemaSource, viewTitle);
    } else {
      descriptor = this.extractSchema(schemaSource, viewTitle);
    }

    let values: unknown = typedResult?.fields ?? result ?? intent.params;
    let message = typedResult?.message as string | undefined;

    if (values && typeof values === "object" && "message" in (values as object)) {
      const { message: msg, ...rest } = values as Record<string, unknown>;
      values = rest;
      if (!message) message = msg as string;
    }

    const responseView: PresentationResult["view"] = {
      intent: intent.type,
      missing: (typedResult?.missing as string[]) || [],
      values,
      schema: this.describeToRecord(descriptor),
      viewDescriptor: descriptor,
      preferredView,
      nextAction: null,
      executionId,
      message,
    };

    // Surface next_action from agent config as a suggested (user-confirmable) action
    const agentConfigForAction = await this.agentResolver.getAgentConfig(agentId);
    const intentConfigForAction = agentConfigForAction?.intents.get(intentId || "");
    const nextActionId = intentConfigForAction?.next_action;
    if (nextActionId && typeof nextActionId === "string") {
      const actionLabel = nextActionId
        .split("_")
        .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
      responseView.suggestedAction = { id: nextActionId, label: actionLabel };
    }

    // Table view logic
    const rawResult = result as Record<string, unknown> | unknown[] | null;
    const resultRows = Array.isArray(rawResult)
      ? rawResult
      : Array.isArray((rawResult as Record<string, unknown>)?.result)
        ? ((rawResult as Record<string, unknown>).result as unknown[])
        : ((rawResult as Record<string, unknown>)?.nextAction as Record<string, unknown>)?.result as unknown[] | undefined;

    if (resultRows && Array.isArray(resultRows)) {
      responseView.rows = resultRows;
      responseView.values = resultRows;

      // Only respect intent-level explicit view — agent-level default should not
      // block the array → table inference (actions have no intent config)
      const config = await this.agentResolver.getAgentConfig(agentId);
      const intentConfig = config?.intents.get(intentId);
      const intentHasExplicitView = !!(intentConfig?.preferredView || (intentConfig as any)?.preferred_view);
      if (!intentHasExplicitView) {
        responseView.preferredView = "table";
      }
    }

    logger.debug("[RuntimePresenter] Final view", {
      preferredView: responseView.preferredView,
      hasRows: !!responseView.rows,
      rowsCount: responseView.rows?.length,
      suggestedAction: responseView.suggestedAction?.id ?? null,
    });

    return { status: "ready", view: responseView };
  }

  // --- Private Helpers ---

  private async resolvePreferredView(agentId: string, intentId: string): Promise<PreferredView> {
    const config = await this.agentResolver.getAgentConfig(agentId);
    if (!config) {
      logger.debug("[RuntimePresenter] No config found for agent", { agentId });
      return "form";
    }
    const intentConfig = config.intents.get(intentId) as Record<string, unknown> | undefined;
    const result =
      (intentConfig?.preferredView as PreferredView) ||
      (intentConfig?.preferred_view as PreferredView) ||
      (config.preferredView as PreferredView) ||
      "form";

    logger.debug("[RuntimePresenter] Resolved preferred view", {
      agentId,
      intentId,
      intentHasView: !!intentConfig?.preferredView || !!intentConfig?.preferred_view,
      intentView: intentConfig?.preferredView || intentConfig?.preferred_view,
      agentView: config.preferredView,
      final: result,
    });

    return result;
  }

  private extractSchema(
    source: AgentDescribeResult | null | undefined,
    title?: string
  ): ViewDescriptor {
    if (!source) return buildDescriptor({ title, parameters: {} });
    return buildDescriptor({ ...source, title } as Parameters<typeof buildDescriptor>[0]);
  }

  private describeToRecord(schema: ViewDescriptor): Record<string, unknown> {
    return schema.fields.reduce<Record<string, unknown>>((acc, field) => {
      acc[field.name] = {
        label: field.label,
        type: field.type,
        required: field.required,
        hint: field.hint,
      };
      return acc;
    }, {});
  }
}
