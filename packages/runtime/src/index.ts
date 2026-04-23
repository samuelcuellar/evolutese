// --------------------------------------------------------------------------
// Imports - Dependencies & Internal Use
// --------------------------------------------------------------------------
import { createBaseConnectorRegistry } from "./connectors";
import MCPRuntime from "./core/MCPRuntime";
import CoreRuntime from "./core/CoreRuntime";
import { logger, type ConnectorRegistry, type IPresenter, type ITenantConnectorRegistry } from "./shared/index";
import { AgenticOrchestrator } from "./core/AgenticOrchestrator";
import { IStateManager } from "./core/StateManager";
import { IThreadManager, InMemoryThreadManager } from "./core/ThreadManager";
import { type IMemoryStore } from "./core/MemoryStore";
import { type AgentResolver, setAgentResolver } from "./utils/AgentResolver";
import { NegotiationEngine } from "./core/NegotiationEngine";
import { ValidationEngine } from "./core/ValidationEngine";
import { AuditLogger } from "./core/AuditLogger";
import { type RuntimePlugin, type RuntimeContext } from "./RuntimePlugin";

// --------------------------------------------------------------------------
// Exports - Public API
// --------------------------------------------------------------------------

// 1. Core Classes & Singletons
export { default as MCPRuntime } from "./core/MCPRuntime";
export { default as CoreRuntime } from "./core/CoreRuntime";
export { Agent, type AgentEvent, type AgentState, type AgentOptions } from "./core/Agent";
export { ExecutionEngine } from "./core/ExecutionEngine";
export { IntentManager } from "./core/IntentManager";
export { NegotiationEngine } from "./core/NegotiationEngine";
export { ValidationEngine } from "./core/ValidationEngine";
export { AuditLogger } from "./core/AuditLogger";
export type { CoreRuntimeDependencies } from "./core/CoreRuntime";
export { default as StateManager, stateManager } from "./core/StateManager";
export { threadManager, InMemoryThreadManager } from "./core/ThreadManager";
export type { IThreadManager } from "./core/ThreadManager";
export { memoryStore, InMemoryMemoryStore } from "./core/MemoryStore";
export type { IMemoryStore } from "./core/MemoryStore";
export { AgenticOrchestrator } from "./core/AgenticOrchestrator";
// ── Graph engine (Data-as-Code architecture) ────────────────────────────────
export {
    GraphExecutor,
    GraphBuilder,
    StateContainer,
    EvolutionEngine,
    CloudBridge,
    route,
} from "./graph";
export type {
    Instruction,
    InstructionMap,
    ConditionFn,
    ConditionMap,
    NodeContext,
    RouteResult,
    RunOptions,
    ExecutionResult,
    CloudBridgeConfig,
} from "./graph";
// ── Graph adapters ──────────────────────────────────────────────────────────
export { GraphRuntimeAdapter, FlowGraphAdapter } from "./graph/adapters";
export type { ConnectorExecutorLike, FlowGraphState } from "./graph/adapters";
// ── Ephemeral node utilities ────────────────────────────────────────────────
export { EphemeralRegistry } from "./graph/ephemeral/EphemeralRegistry";
export { JITInjector } from "./graph/ephemeral/JITInjector";
// ── Checkpoint implementations ──────────────────────────────────────────────
export { InMemoryCheckpointer, NamespacedCheckpointer } from "./checkpoint";
// 2. Core Interfaces & Types
export type { IStateManager, ExecutionContext, ExecutionState, ExecutionSummary, AuditEntry } from "./core/StateManager";
export type {
  ConnectorExecutionContext,
  Connector,
  ConnectorRegistry
} from "./shared/index";
export type { DataConnector } from "./types/connector-base.types";

export type {
  MCPRuntimeOptions
} from "./core/MCPRuntime";

// Presenter — pluggable presentation layer
export type {
  IPresenter,
  PresentationResult,
  ViewDescriptor,
  ViewDescriptorField,
  PreferredView,
} from "./shared/index";

// Tenant connector registry — pluggable per-tenant connector resolution
export type { ITenantConnectorRegistry } from "./shared/index";
export { RuntimePresenter } from "./presenter/RuntimePresenter";
export { HeadlessPresenter } from "./presenter/HeadlessPresenter";


// 3. Utils & Resolvers

export type { AgentResolver } from "./utils/AgentResolver";
export { setAgentResolver, getAgentResolver } from "./utils/AgentResolver";

// Plugin system
export type { RuntimePlugin, RuntimeContext } from "./RuntimePlugin";
export { createRuntimePlugin } from "./RuntimePlugin";

// 4. Connectors
export * from "./connectors";

// 5. Types - Intents & Agents
export type {
  Intent,
  IntentCompletionResult,
  AgentPlugin
} from "./core/IntentManager";
export type {
  AgentParameterDescriptor,
  AgentDescribeResult
} from "./shared/index";

// 6. Types - Validation & Negotiation
export type {
  SchemaDefinition,
  FieldSchema,
  ValidationResult,
  ValidationRules,
  ValidationRule
} from "./core/ValidationEngine";

export type {
  LLMContext
} from "./core/NegotiationEngine";

// 7. Errors
export * from "./errors";



// --------------------------------------------------------------------------
// Bootstrap Logic - Singleton Runtime Management
// --------------------------------------------------------------------------
let runtime: MCPRuntime | null = null;
let coreRuntime: CoreRuntime | null = null;

/**
 * Bootstraps the MCP Runtime with provided configuration.
 * This ensures a singleton instance is created and returned.
 *
 * Plugins run after the base options are applied, allowing pro packages
 * to replace in-memory implementations with persistent ones:
 *
 * @example
 * await bootstrapRuntime({
 *   plugins: [new PersistencePlugin({ url: process.env.DATABASE_URL })],
 * })
 *
 * @param options - Configuration options and optional plugins.
 * @returns The initialized singleton MCPRuntime instance.
 */
export async function bootstrapRuntime(options?: {
  connectors?: ConnectorRegistry;
  stateManager?: IStateManager;
  auditLogger?: AuditLogger;
  threadManager?: IThreadManager;
  memoryStore?: IMemoryStore;
  presenter?: IPresenter;
  tenantConnectorRegistry?: ITenantConnectorRegistry;
  agentResolver?: AgentResolver;
  negotiationEngine?: NegotiationEngine;
  validationEngine?: ValidationEngine;
  maxIterations?: number;
  plugins?: RuntimePlugin[];
}): Promise<MCPRuntime> {
  if (runtime) return runtime;

  // --- Phase 1: build RuntimeContext from base options ---
  const ctx: RuntimeContext = {
    connectors: { ...createBaseConnectorRegistry(), ...(options?.connectors ?? {}) },
    tenantConnectorRegistry: options?.tenantConnectorRegistry,
    stateManager: options?.stateManager,
    auditLogger: options?.auditLogger,
    threadManager: options?.threadManager,
    memoryStore: options?.memoryStore,
    presenter: options?.presenter,
    agentResolver: options?.agentResolver,
    negotiationEngine: options?.negotiationEngine,
    validationEngine: options?.validationEngine,
    maxIterations: options?.maxIterations,
  };

  // --- Phase 2: run plugins (each may override any field in ctx) ---
  for (const plugin of options?.plugins ?? []) {
    try {
      await plugin.install(ctx);
      logger.info(`[Bootstrap] Plugin "${plugin.name}" installed`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      const wrapped = new Error(`[Plugin "${plugin.name}"] ${msg}`);
      if (err instanceof Error) wrapped.stack = err.stack;
      throw wrapped;
    }
  }

  // --- Phase 3: construct instances from final context ---

  if (ctx.agentResolver) {
    setAgentResolver(ctx.agentResolver);
  }

  runtime = new MCPRuntime({
    connectors: ctx.connectors,
    tenantConnectorRegistry: ctx.tenantConnectorRegistry,
  });

  coreRuntime = new CoreRuntime({
    connectorExecutor: runtime,
    stateManager: ctx.stateManager,
    auditLogger: ctx.auditLogger,
    presenter: ctx.presenter,
    agentResolver: ctx.agentResolver,
    negotiationEngine: ctx.negotiationEngine,
    validationEngine: ctx.validationEngine,
  });

  // Resolve the thread manager: explicit > memoryStore-backed > default singleton
  const resolvedThreadManager = ctx.threadManager
    ?? (ctx.memoryStore ? new InMemoryThreadManager(ctx.memoryStore) : undefined);

  if (resolvedThreadManager) {
    coreRuntime.orchestrator = new AgenticOrchestrator(
      resolvedThreadManager,
      coreRuntime.executionEngine,
      coreRuntime.stateManager,
      coreRuntime.agentResolver,
      coreRuntime.runtimePresenter,
      ctx.maxIterations
    );
  } else if (ctx.maxIterations !== undefined) {
    // No custom threadManager but maxIterations was specified — rebuild with same defaults
    coreRuntime.orchestrator = new AgenticOrchestrator(
      undefined,
      coreRuntime.executionEngine,
      coreRuntime.stateManager,
      coreRuntime.agentResolver,
      coreRuntime.runtimePresenter,
      ctx.maxIterations
    );
  }

  // Wire MCPRuntime.executeAgent to CoreRuntime.executeIntent
  runtime.executeAgent = async (agentId: string, actionId: string, input: Record<string, any>) => {
    if (!coreRuntime) {
      throw new Error('CoreRuntime not initialized');
    }

    // Extract metadata from input
    const metadata = input._metadata || {};

    // Call executeIntent through the full pipeline
    const result = await coreRuntime.executeIntent(
      {
        agentId,
        intentId: actionId,
        actionId,
        input: { ...input, _metadata: undefined } // Clean metadata from input
      },
      {
        tenantId: metadata.tenantId || 'default',
        userId: metadata.userId,
        callingAgent: metadata.callingAgent,
        parentExecutionId: metadata.parentExecutionId,
        depth: (metadata.depth || 0) + 1
      }
    );

    return (result as any).result;
  };

  logger.info("[Bootstrap] MCPRuntime initialized");
  return runtime;
}

/**
 * Retrieves the CoreRuntime instance
 */
export function getCoreRuntimeInstance(): CoreRuntime {
  if (!coreRuntime) {
    throw new Error("CoreRuntime not initialized. Call bootstrapRuntime() first.");
  }
  return coreRuntime;
}

/**
 * Retrieves the currently initialized singleton instance of the runtime.
 * Throws an error if bootstrapRuntime() has not been called yet.
 * 
 * @returns The active MCPRuntime instance.
 * @throws Error if runtime is not initialized.
 */
export function getRuntimeInstance(): MCPRuntime {
  if (!runtime) {
    throw new Error("Runtime not initialized. Call bootstrapRuntime() first.");
  }
  return runtime;
}

/**
 * Performs a comprehensive health check of the runtime and its components.
 * Aggregates status from all registered connectors.
 * 
 * @returns An object containing the overall status and detailed component health.
 */
export async function healthCheck(): Promise<Record<string, any>> {
  const rt = runtime;
  const results: Record<string, any> = {
    timestamp: new Date().toISOString(),
    status: "healthy",
    components: {},
  };

  try {
    if (rt) {
      results.components.runtime = await rt.healthCheck();
    }

    const hasUnhealthy = Object.values(results.components).some((component: any) =>
      Object.values(component).some((status) => status === false)
    );
    if (hasUnhealthy) results.status = "degraded";
  } catch (error) {
    results.status = "unhealthy";
    results.error = error instanceof Error ? error.message : String(error);
  }

  return results;
}
export { FlowExecutor } from './core/FlowExecutor';

// ── Re-exports from absorbed packages ──────────────────────────────────────
// Everything previously in @evolutese/shared
export * from "./shared/index";
// Everything previously in @evolutese/llm
export * from "./llm/index";
import { Agent, AgentOptions } from "./core/Agent";

/**
 * Creates a standalone Agent instance for library-style usage.
 * Useful for BE-only or embedded scenarios.
 */
export function createAgent(options: AgentOptions): Agent {
  return new Agent(options);
}
