import { parseIntent, Intent, IntentManager, AgentPlugin } from "./IntentManager";
import { resolveAgentForIntent, ExecutionEngine } from "./ExecutionEngine";
import { ValidationEngine } from "./ValidationEngine";
import { NegotiationEngine, LLMContext } from "./NegotiationEngine";
import { logger, type AgentDescribeResult, type ExecutionTraceEvent, type IPresenter } from "../shared/index";
import stateManager, { IStateManager, ExecutionContext } from "./StateManager";
import { AuditLogger } from "./AuditLogger";
import { type AgentResolver, getAgentResolver } from "../utils/AgentResolver";
import { HeadlessPresenter } from "../presenter/HeadlessPresenter";
import { AgenticOrchestrator } from "./AgenticOrchestrator";

export interface EventPayload extends Record<string, unknown> {
  text?: string;
  content?: string;
}

export interface ExecutionContextOptions {
  tenantId: string;
  userId?: string;
  threadId?: string;
  parentExecutionId?: string;
  llmConfig?: LLMContext;
  skipPresentation?: boolean;
  onEvent?: (event: ExecutionTraceEvent) => void;
}

function isEnabledEnv(name: string, defaultOn = true): boolean {
  const value = (process.env[name] || "").trim().toLowerCase();
  if (!value) return defaultOn;
  return !(value === "0" || value === "false" || value === "off");
}

export interface CoreRuntimeDependencies {
  stateManager?: IStateManager;
  auditLogger?: AuditLogger;
  agentResolver?: AgentResolver;
  intentManager?: IntentManager;
  validationEngine?: ValidationEngine;
  negotiationEngine?: NegotiationEngine;
  executionEngine?: ExecutionEngine;
  orchestrator?: AgenticOrchestrator;
  connectorExecutor?: { execute(connectorName: string, params: Record<string, unknown>, context?: Record<string, unknown>): Promise<unknown> };
  /**
   * Override the presentation layer. Defaults to RuntimePresenter (form/table web views).
   * Pass any IPresenter implementation to change how execution results are surfaced.
   */
  presenter?: IPresenter;
}

export class CoreRuntime {
  public stateManager: IStateManager;
  public auditLogger: AuditLogger;
  public agentResolver: AgentResolver;
  public intentManager: IntentManager;
  public validationEngine: ValidationEngine;
  public negotiationEngine: NegotiationEngine;
  public executionEngine: ExecutionEngine;
  public runtimePresenter: IPresenter;
  public orchestrator: AgenticOrchestrator;

  constructor(dependencies: CoreRuntimeDependencies = {}) {
    this.stateManager = dependencies.stateManager || stateManager;
    this.auditLogger = dependencies.auditLogger || new AuditLogger(this.stateManager);
    this.agentResolver = dependencies.agentResolver || getAgentResolver();

    this.intentManager = dependencies.intentManager || new IntentManager();
    this.validationEngine = dependencies.validationEngine || new ValidationEngine();
    this.negotiationEngine = dependencies.negotiationEngine || new NegotiationEngine();

    this.executionEngine = dependencies.executionEngine || new ExecutionEngine(
      this.stateManager,
      this.auditLogger,
      this.agentResolver,
      dependencies.connectorExecutor
    );
    this.runtimePresenter = dependencies.presenter || new HeadlessPresenter();
    this.orchestrator = dependencies.orchestrator || new AgenticOrchestrator(
      undefined,
      this.executionEngine,
      this.stateManager,
      this.agentResolver,
      this.runtimePresenter
    );
  }

  async init() {
    // No-op: registry is configured externally.
  }

  /**
   * Universal entry point for event-driven execution.
   * Accepts free-text events (type: "free_text" | "user.message") or structured
   * intent events (type: "agent.intent"). Routes to agentic or deterministic path.
   */
  async emit(
    event: { type: string; payload: EventPayload },
    context: ExecutionContextOptions
  ): Promise<unknown> {
    const { type, payload } = event;
    const { tenantId, onEvent, llmConfig } = context;

    // 1. Process "free_text" events (Intent Parsing layer)
    if (type === "free_text" || type === "user.message") {
      const text = payload.text || payload.content || String(payload);
      return this.handleFreeText({ ...context, text });
    }

    // 2. Direct Intent Routing
    const [agentId, intentId] = type.split(".");
    if (!agentId || !intentId) {
      throw new Error(`Invalid event type format: '${type}'. Expected 'agent.intent'.`);
    }

    // Create execution context
    const executionId = await this.stateManager.createExecutionContext(
      agentId,
      intentId,
      { ...payload, _metadata: { tenantId, userId: context.userId } }
    );

    await this.auditLogger.logLifecycle(executionId, "Execution context created", { agentId, intentId });

    try {
      const agentPlugin = resolveAgentForIntent(type, this.agentResolver);
      const intent: Intent = { type, params: payload };

      // Complete intent (Negotiation + Validation layer)
      // This part is the "Opinionated" layer. If the user provided all required fields, it's a no-op.
      const negotiation = await this.completeIntent(intent, agentPlugin, {
        ...llmConfig,
        apiKey: llmConfig?.apiKey || (isEnabledEnv("INTENT_LLM_EXTRACT_ENABLED", true) ? (process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY) : undefined),
        modelId: llmConfig?.modelId || process.env.LLM_MODEL || process.env.OPENAI_MODEL,
      });

      if (negotiation.status === "incomplete") {
        await this.stateManager.updateState(executionId, "INCOMPLETE", {
          payload: negotiation.intent.params,
          missingFields: negotiation.missing
        });
        return await this.runtimePresenter.presentIncomplete(executionId, negotiation.intent, negotiation.missing, negotiation.schema ?? null);
      }

      // Ready to execute
      await this.stateManager.updateState(executionId, "READY", { payload: negotiation.intent.params });
      
      const execution = await this.executionEngine.executeAction(executionId, negotiation.intent, onEvent, llmConfig);

      // Present result
      if (context.skipPresentation) {
        return execution;
      }

      const agentConfig = await this.agentResolver.getAgentConfig(agentId);
      const outputSchema = agentConfig?.intents.get(intentId)?.outputSchema;

      return await this.runtimePresenter.presentExecutionResult(
        executionId,
        negotiation.intent,
        execution,
        negotiation.schema ?? null,
        outputSchema
      );
    } catch (error) {
      if (executionId) {
        await this.stateManager.updateState(executionId, "ERROR", { result: { error: String(error) } });
      }
      
      if (context.skipPresentation) {
        throw error;
      }

      return this.runtimePresenter.presentError(type, error as Error | string, executionId, payload);
    }
  }

  private async handleFreeText(input: {
    text: string;
    tenantId: string;
    threadId?: string;
    parentExecutionId?: string;
    llmConfig?: LLMContext;
    onEvent?: (event: ExecutionTraceEvent) => void
  }): Promise<unknown> {
    const { text, tenantId, parentExecutionId, threadId, llmConfig, onEvent } = input;

    if (onEvent) {
      onEvent({
        type: 'STEP_START',
        agentId: "system",
        stepId: "analyze_request",
        message: "Analyzing request...",
        timestamp: new Date().toISOString()
      });
    }

    let intent = await parseIntent({ text, tenantId });
    logger.debug(`[CoreRuntime] Parsed intent: ${intent.type}`, { tenantId });

    // ROUTING LOGIC
    if (intent.type === "free_text") {
      const match = await this.agentResolver.match(intent.params.text as string, { tenantId });

      if (!match || match.confidence < 1.0) {
        logger.info(`[CoreRuntime] Match confidence < 1.0. Delegating to Agentic Orchestrator`);
        const targetThreadId = threadId || parentExecutionId || `thread_${Date.now()}`;
      return await this.orchestrator.handleInteraction(
        { threadId: targetThreadId, tenantId, text: intent.params.text as string },
        llmConfig,
        onEvent
      );
    }

    const normalizedAction = match.action.startsWith(`${match.agentId}.`)
      ? match.action.slice(match.agentId.length + 1)
      : match.action;
    
    intent = {
      type: `${match.agentId}.${normalizedAction}`,
      params: { ...(match.params || {}), text: intent.params.text as string },
      confidence: match.confidence,
    };
    }

    return this.emit(
      { type: intent.type, payload: intent.params },
      input
    );
  }

  /**
   * Executes an intent through the full pipeline (negotiation, validation, execution)
   * Used for both user requests (via emit) and cross-agent invocations
   */

  async executeIntent(
    intentSpec: {
      agentId: string;
      intentId: string;
      actionId: string;
      input: Record<string, unknown>;
    },
    context: {
      tenantId: string;
      userId?: string;
      callingAgent?: string;
      parentExecutionId?: string;
      depth?: number;
      llmConfig?: LLMContext;
      onEvent?: (event: ExecutionTraceEvent) => void;
    }
  ): Promise<unknown> {
    const depth = context.depth || 0;
    const MAX_DEPTH = 10;

    // Check depth limit
    if (depth >= MAX_DEPTH) {
      throw new Error(`Max execution depth (${MAX_DEPTH}) exceeded`);
    }

    // Detect circular dependencies
    if (context.parentExecutionId) {
      const chain = await this.getExecutionChain(context.parentExecutionId);
      const circular = chain.some(
        exec => exec.agentId === intentSpec.agentId && exec.intentId === intentSpec.intentId
      );
      if (circular) {
        throw new Error(
          `Circular dependency detected: ${intentSpec.agentId}.${intentSpec.intentId}`
        );
      }
    }

    // Enrich input with metadata
    const enrichedInput = {
      ...intentSpec.input,
      _metadata: {
        ...(intentSpec.input._metadata || {}),
        parentExecutionId: context.parentExecutionId,
        callingAgent: context.callingAgent,
        depth,
        tenantId: context.tenantId,
        userId: context.userId
      }
    };

    // Create execution context
    const executionId = await this.stateManager.createExecutionContext(
      intentSpec.agentId,
      intentSpec.intentId,
      enrichedInput
    );

    await this.auditLogger.logLifecycle(executionId, 'Execution context created', {
      agentId: intentSpec.agentId,
      intentId: intentSpec.intentId,
      depth,
      parentExecutionId: context.parentExecutionId,
      callingAgent: context.callingAgent
    });

    try {
      // Resolve agent
      const agentPlugin = resolveAgentForIntent(
        `${intentSpec.agentId}.${intentSpec.intentId}`,
        this.agentResolver
      );

      // Build intent object with enriched params containing tenantId
      const intent: Intent = {
        type: `${intentSpec.agentId}.${intentSpec.intentId}`,
        params: enrichedInput
      };

      // Complete intent (negotiation + validation)
      const llmEnabled = isEnabledEnv('INTENT_LLM_EXTRACT_ENABLED', true);
      const negotiation = await this.completeIntent(intent, agentPlugin, {
        ...context.llmConfig,
        apiKey: context.llmConfig?.apiKey || (llmEnabled ? (process.env.LLM_API_KEY ?? process.env.OPENAI_API_KEY) : undefined),
        modelId: context.llmConfig?.modelId || process.env.LLM_MODEL || process.env.OPENAI_MODEL,
      });

      // Handle incomplete intent
      if (negotiation.status === 'incomplete') {
        await this.stateManager.updateState(executionId, 'INCOMPLETE', {
          payload: negotiation.intent.params,
          missingFields: negotiation.missing
        });

        await this.auditLogger.logNegotiation(executionId, 'Negotiation incomplete', {
          missing: negotiation.missing
        });

        throw new Error(
          `Incomplete intent for ${intent.type}: missing ${negotiation.missing.join(', ')}`
        );
      }

      // Mark as READY
      await this.stateManager.updateState(executionId, 'READY', {
        payload: negotiation.intent.params
      });

      await this.auditLogger.logNegotiation(executionId, 'Negotiation complete', {
        finalParams: negotiation.intent.params
      });

      // Execute action
      const execution = await this.executionEngine.executeAction(
        executionId,
        negotiation.intent,
        context.onEvent,
        context.llmConfig
      );

      return {
        executionId,
        agentId: intentSpec.agentId,
        intentId: intentSpec.intentId,
        state: 'DONE',
        result: execution,
        metadata: {
          depth,
          parentExecutionId: context.parentExecutionId
        }
      };

    } catch (error) {
      // Update state to ERROR
      await this.stateManager.updateState(executionId, 'ERROR', {
        result: { error: error instanceof Error ? error.message : String(error) }
      });

      await this.auditLogger.logError(executionId, 'Execution failed', {
        error: error instanceof Error ? error.message : String(error)
      });

      throw error;
    }
  }

  /**
   * Gets the execution chain from a parent execution ID
   */
  private async getExecutionChain(executionId: string): Promise<ExecutionContext[]> {
    const chain: ExecutionContext[] = [];
    let current: string | undefined = executionId;

    while (current) {
      const ctx = await this.stateManager.getState(current);
      if (!ctx || !ctx.payload) break;

      chain.push(ctx);
      current = (ctx.payload as any)?._metadata?.parentExecutionId;
    }

    return chain;
  }

  /**
   * Completes an intent by orchestrating validation and negotiation
   */
  private async completeIntent(
    intent: Intent,
    agent: AgentPlugin | null | undefined,
    llmContext?: LLMContext
  ): Promise<{ status: "incomplete" | "complete"; intent: Intent; missing: string[]; schema?: AgentDescribeResult | null }> {
    // Normalize the intent
    const normalizedIntent = this.intentManager.normalizeIntent(intent);

    // Get agent schema
    const agentSchema = await this.intentManager.getAgentSchema(normalizedIntent, agent);

    // Extract schema information
    const schemaInfo = this.intentManager.extractSchemaInfo(agentSchema);

    // Delegate to NegotiationEngine
    const negotiation = await this.negotiationEngine.negotiate(
      normalizedIntent.params,
      schemaInfo,
      llmContext
    );

    // If there are missing fields, return incomplete status
    if (negotiation.missing.length > 0) {
      return {
        status: "incomplete",
        intent: {
          ...normalizedIntent,
          params: negotiation.payload
        },
        missing: negotiation.missing,
        schema: agentSchema
      };
    }

    // Intent is complete
    return {
      status: "complete",
      intent: {
        ...normalizedIntent,
        params: negotiation.payload
      },
      missing: [],
      schema: agentSchema
    };
  }
}

export default CoreRuntime;
