import { parameterResolver, logger, type DataState } from "../../shared/index";
import type { Instruction, InstructionMap, NodeContext } from "../types";
import { EphemeralRegistry } from "../ephemeral/EphemeralRegistry";

// ─────────────────────────────────────────────
// Connector / agent executor interfaces
// (mirrors what ConnectorExecutor / MCPRuntime expose)
// ─────────────────────────────────────────────

export interface ConnectorExecutorLike {
    execute(connectorName: string, params: Record<string, any>, context?: any): Promise<any>;
    executeAgent?(agentId: string, actionId: string, input: Record<string, any>): Promise<any>;
}

// ─────────────────────────────────────────────
// GraphRuntimeAdapter
// ─────────────────────────────────────────────

/**
 * GraphRuntimeAdapter — bridges the new graph engine with the existing
 * ConnectorExecutor / MCPRuntime infrastructure.
 *
 * Translates the graph's `Instruction<D>` abstraction into concrete calls to:
 *  - Named connectors  (`db`, `llm`, `api`, `mail`, …)
 *  - Cross-agent actions via `executeAgent`
 *  - LLM prompts
 *
 * Usage inside ExecutionEngine:
 * ```ts
 * const adapter = new GraphRuntimeAdapter(this.connectorExecutor);
 * const instructions = adapter.fromStepMap({
 *   fetchUser:   adapter.connector('db',  { operation: 'findOne', collection: 'users' }),
 *   callBilling: adapter.agentCall('billing', 'getInvoice'),
 *   summarize:   adapter.llm('Summarize {{input.text}}'),
 * });
 * ```
 */
export class GraphRuntimeAdapter<D extends DataState = DataState> {

    constructor(
        private readonly executor: ConnectorExecutorLike,
        private readonly agentId: string = 'unknown',
        private readonly actionId: string = 'unknown'
    ) { }

    // ── Instruction factories ─────────────────────────────────────────────────

    /**
     * Creates an Instruction that calls a named connector.
     *
     * `fixedParams` are merged with ctx.state at call time.
     * Template strings in `fixedParams` values are resolved against `ctx.state`.
     *
     * @example
     * adapter.connector('db', { operation: 'findOne', collection: 'users', filter: { id: '{{input.userId}}' } })
     */
    connector(
        connectorName: string,
        fixedParams?: Record<string, unknown>
    ): Instruction<D> {
        return async (ctx: NodeContext<D>) => {
            const stateAsRecord = ctx.state as Record<string, any>;
            const resolved = fixedParams
                ? parameterResolver.resolveObject(fixedParams as Record<string, any>, stateAsRecord)
                : {};
            const params = { ...stateAsRecord, ...resolved };

            logger.debug(`[GraphRuntimeAdapter] connector '${connectorName}'`, { node: ctx.nodeId });

            const result = await this.executor.execute(connectorName, params, {
                agent: this.agentId,
                action: ctx.nodeId,
                intent: `${this.agentId}.${this.actionId}`,
                input: stateAsRecord,
            });

            return { [ctx.nodeId]: result } as Partial<D>;
        };
    }

    /**
     * Creates an Instruction that calls another agent's action.
     * Requires `executor.executeAgent` to be present.
     */
    agentCall(targetAgentId: string, targetActionId: string): Instruction<D> {
        return async (ctx: NodeContext<D>) => {
            if (!this.executor.executeAgent) {
                throw new Error(
                    `[GraphRuntimeAdapter] Node '${ctx.nodeId}': ` +
                    `executor does not support executeAgent. ` +
                    `Cannot call '${targetAgentId}.${targetActionId}'.`
                );
            }

            const input = {
                ...(ctx.state as Record<string, any>),
                _metadata: { callingAgent: this.agentId },
            };

            logger.debug(`[GraphRuntimeAdapter] agent call '${targetAgentId}.${targetActionId}'`, { node: ctx.nodeId });

            const result = await this.executor.executeAgent(targetAgentId, targetActionId, input);
            return { [ctx.nodeId]: result } as Partial<D>;
        };
    }

    /**
     * Creates an Instruction that calls the LLM connector.
     * `promptTemplate` may contain `{{state.field}}` placeholders.
     */
    llm(
        promptTemplate: string,
        opts?: { outputSchema?: object; model?: string; temperature?: number }
    ): Instruction<D> {
        return async (ctx: NodeContext<D>) => {
            const state = ctx.state as Record<string, any>;
            const prompt = parameterResolver.resolveString(promptTemplate, state);

            logger.debug(`[GraphRuntimeAdapter] LLM call`, { node: ctx.nodeId, prompt: prompt.slice(0, 80) });

            const result = await this.executor.execute('llm', {
                prompt,
                outputSchema: opts?.outputSchema,
                model: opts?.model,
                temperature: opts?.temperature,
            }, {
                agent: this.agentId,
                action: ctx.nodeId,
                intent: `${this.agentId}.${this.actionId}`,
                input: state,
            });

            return { [ctx.nodeId]: result } as Partial<D>;
        };
    }

    // ── Registry builder ──────────────────────────────────────────────────────

    /**
     * Build an EphemeralRegistry from a key→Instruction map.
     * Convenience wrapper — avoids manually calling `registry.register()` for each entry.
     */
    buildRegistry(instructions: InstructionMap<D>): EphemeralRegistry<D> {
        const registry = new EphemeralRegistry<D>(instructions);
        return registry;
    }
}
