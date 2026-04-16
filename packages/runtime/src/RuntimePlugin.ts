import type { ConnectorRegistry, IPresenter, ITenantConnectorRegistry } from "./shared/index";
import type { IStateManager } from "./core/StateManager";
import type { IThreadManager } from "./core/ThreadManager";
import type { IMemoryStore } from "./core/MemoryStore";
import type { AgentResolver } from "./utils/AgentResolver";
import type { NegotiationEngine } from "./core/NegotiationEngine";
import type { ValidationEngine } from "./core/ValidationEngine";
import type { AuditLogger } from "./core/AuditLogger";

/**
 * Mutable context passed to each plugin during bootstrap.
 * Plugins read and override values here; the runtime is constructed
 * from the final state after all plugins have run.
 */
export interface RuntimeContext {
  connectors: ConnectorRegistry;
  tenantConnectorRegistry?: ITenantConnectorRegistry;
  stateManager?: IStateManager;
  auditLogger?: AuditLogger;
  threadManager?: IThreadManager;
  memoryStore?: IMemoryStore;
  presenter?: IPresenter;
  agentResolver?: AgentResolver;
  negotiationEngine?: NegotiationEngine;
  validationEngine?: ValidationEngine;
  maxIterations?: number;
  /** Open-ended bag for pro packages to store extra context (e.g. checkpointer) */
  [key: string]: unknown;
}

/**
 * A plugin that installs one or more capabilities into the runtime during bootstrap.
 *
 * @example
 * class PersistencePlugin implements RuntimePlugin {
 *   name = 'persistence'
 *   async install(ctx) {
 *     const db = await connect(this.config.url)
 *     ctx.memoryStore    = new PgMemoryStore(db)
 *     ctx.threadManager  = new PgThreadManager({ pool: db, memoryStore: ctx.memoryStore })
 *     ctx.stateManager   = new PgStateManager(db)
 *   }
 * }
 */
export interface RuntimePlugin {
  readonly name: string;
  install(ctx: RuntimeContext): void | Promise<void>;
}

/**
 * Functional helper — creates a named plugin from a plain install function.
 * Useful for lightweight, one-off customisations without a class.
 *
 * @example
 * bootstrapRuntime({
 *   plugins: [
 *     createRuntimePlugin('custom-agent-resolver', (ctx) => {
 *       ctx.agentResolver = myResolver;
 *     }),
 *   ],
 * })
 */
export function createRuntimePlugin(
  name: string,
  install: (ctx: RuntimeContext) => void | Promise<void>,
): RuntimePlugin {
  return { name, install };
}
