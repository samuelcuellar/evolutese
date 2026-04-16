import {
  type IPresenter,
  type PresentationResult,
} from "../shared/index";

/**
 * HeadlessPresenter — minimal IPresenter implementation for core and CLI usage.
 *
 * Produces clean JSON results without opinionated web-UI descriptors.
 * Use this when you only care about data results or want to implement
 * your own UI mapping at the consumer level.
 */
export class HeadlessPresenter implements IPresenter {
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
    _schema: any | null
  ): Promise<PresentationResult> {
    return {
      status: "incomplete",
      view: {
        intent: intent.type,
        missing,
        values: intent.params,
        schema: {},
        viewDescriptor: { fields: [] },
        preferredView: "form",
        executionId,
      },
    };
  }

  async presentExecutionResult(
    executionId: string,
    intent: { type: string; params: Record<string, unknown> },
    result: unknown,
    _schemaSource: any | null,
    _outputSchemaSource: unknown = null
  ): Promise<PresentationResult> {
    return {
      status: "ready",
      view: {
        intent: intent.type,
        missing: [],
        values: (result as any)?.result ?? result ?? {},
        schema: {},
        viewDescriptor: { fields: [] },
        preferredView: "form",
        executionId,
        message: (result as any)?.message,
      },
    };
  }
}
