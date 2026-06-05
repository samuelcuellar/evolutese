import { bootstrapRuntime, getCoreRuntimeInstance, setAgentResolver, threadManager, type AgentResolver, type RuntimePlugin, RuntimePresenter, type ExecutionTraceEvent, type AgentDefinition } from "@evolutese/runtime";
import { AgentRegistry, BaseAgent, AgentValidator } from "@evolutese/agent-catalog";
import path from "path";

export interface EvoluteseClientOptions {
  connectors?: Record<string, any>;
  tenantId?: string;
  catalogSync?: "local";
  apiKey?: string;
  provider?: string;
  model?: string;
  plugins?: RuntimePlugin[];
  agentsDir?: string;
  /** Inline agent definitions (YAML strings or parsed objects). When provided,
   *  filesystem loading is skipped — safe for environments without a filesystem. */
  agents?: (string | AgentDefinition)[];
  /** Extra instructions appended to the orchestrator's base system prompt.
   *  Use this to add domain-specific context without overriding the SDK defaults. */
  systemPromptSuffix?: string;
}

export interface ExecutePayload {
  tenant_id: string;
  text?: string;
  intent?: string;
  action?: string | null;
  values?: Record<string, any>;
  parentExecutionId?: string;
  threadId?: string;
}

export interface ExecutionResult {
  success: boolean;
  status: string;
  /** Set when the runtime needs clarification from the user before executing */
  question?: string;
  /** The thread ID for persistent conversations */
  threadId?: string;
  view?: {
    intent?: string;
    preferredView?: string;
    values?: unknown;
    rows?: unknown[];
    schema?: Record<string, unknown>;
    missing?: string[];
    message?: string;
  };
}

export class EvoluteseClient {
  private options: EvoluteseClientOptions;

  constructor(options: EvoluteseClientOptions = {}) {
    this.options = options;
  }

  async init(): Promise<void> {
    if (this.options.agents?.length) {
      const { parse } = await import("yaml");
      const validator = new AgentValidator();
      for (const raw of this.options.agents) {
        const parsed = typeof raw === "string" ? parse(raw) : raw;
        const definition = validator.validate(parsed, typeof raw === "string" ? "(inline)" : `(inline:${(raw as any).id ?? "unknown"})`);
        const agent = new BaseAgent(definition);
        AgentRegistry.registerAgent(agent, definition);
      }
    } else {
      const localAgentsDir = this.options.agentsDir ?? path.join(process.cwd(), "agents");
      AgentRegistry.configure({ agentsDir: localAgentsDir });
      await AgentRegistry.loadFromRegistry();
    }

    setAgentResolver(AgentRegistry as unknown as AgentResolver);
    await bootstrapRuntime({
      connectors: this.options.connectors,
      plugins: this.options.plugins,
      presenter: new RuntimePresenter(),
    });
  }

  /** Fire-and-forget: returns the final result without streaming events. */
  async execute(payload: ExecutePayload): Promise<ExecutionResult> {
    return this._execute(payload);
  }

  /** Streaming: emits trace events as they arrive, then returns the final result. */
  async stream(
    payload: ExecutePayload,
    onEvent: (event: ExecutionTraceEvent) => void
  ): Promise<ExecutionResult> {
    return this._execute(payload, onEvent);
  }

  /** Removes a thread from in-memory state so a cleared chat starts truly fresh. */
  clearThread(threadId: string): void {
    threadManager.deleteThread(threadId);
  }

  /**
   * Permanently registers a programmatic agent definition so it can be
   * referenced by id in subsequent `execute()` / `stream()` calls.
   *
   * The agent remains in the registry until the process exits (or until you
   * call `AgentRegistry.unregisterAgent(id)` manually).
   */
  registerAgent(definition: AgentDefinition): void {
    const agent = new BaseAgent(definition);
    AgentRegistry.registerAgent(agent, definition);
  }

  /**
   * One-shot execution of an intent on a programmatic agent definition.
   *
   * Registers the agent, executes the intent, then removes it from the
   * registry — so it never pollutes the global catalog.
   *
   * Note: concurrent `runAgent` calls with the same `definition.id` will
   * collide (the second call overwrites the first registration).  Use
   * unique ids or `registerAgent()` + `execute()` when running in parallel.
   */
  async runAgent(
    definition: AgentDefinition,
    intentName: string,
    values: Record<string, any>,
    options?: { tenant_id?: string; onEvent?: (event: ExecutionTraceEvent) => void }
  ): Promise<ExecutionResult> {
    const agent = new BaseAgent(definition);
    AgentRegistry.registerAgent(agent, definition);
    try {
      return await this._execute(
        {
          tenant_id: options?.tenant_id ?? "default",
          intent: `${definition.id}.${intentName}`,
          values,
        },
        options?.onEvent
      );
    } finally {
      AgentRegistry.unregisterAgent(definition.id);
    }
  }

  // ── Core ────────────────────────────────────────────────────────────────────

  private async _execute(
    payload: ExecutePayload,
    onEvent?: (event: ExecutionTraceEvent) => void
  ): Promise<ExecutionResult> {
    const runtime = getCoreRuntimeInstance();
    if (!runtime) throw new Error("Runtime not initialized. Call init() first.");

    const emit = onEvent ?? (() => {});

    if (payload.intent) {
      return this._executeIntent(payload, emit, runtime);
    }

    if (payload.text) {
      return this._executeText(payload, emit, runtime);
    }

    throw new Error("Either 'text' or 'intent' must be provided");
  }

  private async _executeIntent(
    payload: ExecutePayload,
    onEvent: (event: ExecutionTraceEvent) => void,
    runtime: NonNullable<ReturnType<typeof getCoreRuntimeInstance>>
  ): Promise<ExecutionResult> {
    const actionTarget = payload.action || payload.intent!;
    const [agentId, ...rest] = actionTarget.split(".");
    const actionId = rest.join(".");

    const agentConfig = await runtime.agentResolver.getAgentConfig(agentId);
    const intentConfig = agentConfig?.intents.get(actionId);

    let execution: any;
    try {
      execution = await runtime.executeIntent(
        { agentId, intentId: actionId, actionId, input: payload.values || {} },
        {
          tenantId: payload.tenant_id,
          parentExecutionId: payload.parentExecutionId,
          onEvent,
          llmConfig: {
            apiKey: this.options.apiKey,
            providerId: this.options.provider,
            modelId: this.options.model,
            systemPromptSuffix: this.options.systemPromptSuffix,
          },
        }
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      // Missing required fields — return an empty form so the user can fill them in
      if (msg.startsWith("Incomplete intent")) {
        const missing = msg.replace(/^Incomplete intent for [^:]+: missing /, "").split(", ").filter(Boolean);
        const inputSchema = (intentConfig as any)?.inputSchema ?? (intentConfig as any)?.input_schema ?? {};
        return {
          success: true,
          status: "incomplete",
          view: {
            intent: payload.intent,
            missing,
            values: payload.values ?? {},
            schema: inputSchema,
            preferredView: "form",
          },
        };
      }
      throw err;
    }

    const executionResult = execution.result?.result ?? execution.result;

    let preferredView = "document";
    if (intentConfig?.preferredView || (intentConfig as any)?.preferred_view) {
      preferredView = intentConfig?.preferredView ?? (intentConfig as any)?.preferred_view;
    } else if (Array.isArray(executionResult)) {
      preferredView = "table";
    }

    return {
      success: true,
      status: "ready",
      view: {
        intent: payload.intent,
        preferredView,
        values: executionResult,
        ...(Array.isArray(executionResult) ? { rows: executionResult } : {}),
        schema: {},
        missing: [],
        message: executionResult?.message ?? `Processed ${payload.intent}`,
      },
    };
  }

  private async _executeText(
    payload: ExecutePayload,
    onEvent: (event: ExecutionTraceEvent) => void,
    runtime: NonNullable<ReturnType<typeof getCoreRuntimeInstance>>
  ): Promise<ExecutionResult> {
    const responseData: any = await runtime.emit(
      { type: "free_text", payload: { text: payload.text } },
      {
        tenantId: payload.tenant_id,
        parentExecutionId: payload.parentExecutionId,
        threadId: payload.threadId,
        llmConfig: {
          apiKey: this.options.apiKey,
          providerId: this.options.provider,
          modelId: this.options.model,
          systemPromptSuffix: this.options.systemPromptSuffix,
        },
        onEvent,
      }
    );

    return {
      success: true,
      status: responseData?.status ?? "unknown",
      view: responseData?.view,
      question: responseData?.question,
      threadId: responseData?.threadId,
    };
  }
}
