import { parameterResolver, logger, type AgentFlow, type FlowStep, type NodeDescriptor, type EdgeDescriptor } from "../../shared/index";
import { StateContainer } from "../StateContainer";
import { EphemeralRegistry } from "../ephemeral/EphemeralRegistry";
import type { Instruction, ConditionMap } from "../types";
import type { ActionRunner } from "../../core/FlowExecutor";

// ─────────────────────────────────────────────
// State shape used during flow graph execution
// ─────────────────────────────────────────────

export interface FlowGraphState extends Record<string, unknown> {
    /** Original input passed to the flow */
    input: Record<string, unknown>;
    /** Accumulated step outputs, keyed by step id */
    steps: Record<string, unknown>;
}

// ─────────────────────────────────────────────
// FlowGraphAdapter
// ─────────────────────────────────────────────

/**
 * Converts an AgentFlow (FlowStep[]) into a StateContainer + EphemeralRegistry
 * ready for GraphExecutor.execute().
 *
 * Each FlowStep becomes a graph node. The ActionRunner from ExecutionEngine
 * handles the actual routing (LLM shorthand, cross-agent calls, connectors).
 *
 * After execution, the final result is in: container.data.steps[lastStepId]
 */
export class FlowGraphAdapter {

    static convert(
        flow: AgentFlow,
        input: Record<string, any>,
        executionId: string,
        runner: ActionRunner,
        metadata?: Record<string, any>
    ): {
        container: StateContainer<FlowGraphState>;
        registry: EphemeralRegistry<FlowGraphState>;
        conditions: ConditionMap<FlowGraphState>;
    } {
        const nodes: NodeDescriptor[] = [];
        const edges: EdgeDescriptor[] = [];
        const instructions: Record<string, Instruction<FlowGraphState>> = {};
        const conditions: Record<string, ConditionMap<FlowGraphState>[string]> = {};

        // Synthetic start node
        nodes.push({ id: '__start', instruction: '__start' });
        instructions['__start'] = async () => undefined;

        for (let i = 0; i < flow.steps.length; i++) {
            const step = flow.steps[i];
            const nodeId = `step_${step.id}`;
            const prevNodeId = i === 0 ? '__start' : `step_${flow.steps[i - 1].id}`;

            nodes.push({ id: nodeId, instruction: nodeId });
            instructions[nodeId] = FlowGraphAdapter._buildInstruction(step, runner, metadata);

            // Conditional edge (skip step if condition is false)
            if (step.condition) {
                const condKey = `cond_${step.id}`;
                const conditionExpr = step.condition;
                conditions[condKey] = (state) => {
                    const ctx = { ...state.input as Record<string, any>, ...state.steps as Record<string, any> };
                    return FlowGraphAdapter._evalCondition(conditionExpr, ctx, step.id);
                };
                edges.push({ from: prevNodeId, to: nodeId, condition: condKey });
            } else {
                edges.push({ from: prevNodeId, to: nodeId });
            }
        }

        // Wire explicit `next` overrides: add edges that bypass sequential order
        for (const step of flow.steps) {
            if (step.next) {
                const targetId = `step_${step.next}`;
                const exists = flow.steps.some(s => s.id === step.next);
                if (exists) {
                    edges.push({ from: `step_${step.id}`, to: targetId });
                } else {
                    logger.warn(`[FlowGraphAdapter] Step '${step.id}' has invalid next target '${step.next}'`);
                }
            }
        }

        const initialState: FlowGraphState = {
            input: { ...input },
            steps: {},
        };

        const container = StateContainer.create<FlowGraphState>(
            initialState,
            {
                startNode: '__start',
                nodes: Object.fromEntries(nodes.map(n => [n.id, n])),
                edges,
            },
            executionId
        );

        const registry = new EphemeralRegistry<FlowGraphState>(instructions);

        return { container, registry, conditions };
    }

    private static _buildInstruction(
        step: FlowStep,
        runner: ActionRunner,
        metadata?: Record<string, any>
    ): Instruction<FlowGraphState> {
        return async (ctx) => {
            if (step.action === 'noop') {
                return { steps: { ...ctx.state.steps as Record<string, any>, [step.id]: {} } };
            }

            const resolutionCtx = {
                ...ctx.state.input as Record<string, any>,
                ...ctx.state.steps as Record<string, any>,
                metadata,
            };

            const resolvedParams = step.params
                ? parameterResolver.resolveObject(step.params, resolutionCtx) as Record<string, any>
                : { ...resolutionCtx };

            logger.debug(`[FlowGraphAdapter] Executing step '${step.id}' action='${step.action}'`);

            let result: unknown;
            try {
                result = await runner.execute(step.action, resolvedParams);
            } catch (err) {
                if (step.continue_on_error) {
                    result = { error: (err as Error).message };
                } else {
                    throw err;
                }
            }

            return {
                steps: { ...ctx.state.steps as Record<string, any>, [step.id]: result },
            };
        };
    }

    private static _evalCondition(
        expression: string,
        ctx: Record<string, any>,
        stepId: string
    ): boolean {
        try {
            const keys = Object.keys(ctx);
            const values = Object.values(ctx);
            return Boolean(new Function(...keys, `return ${expression};`)(...values)); // NOSONAR: intentional dynamic eval for condition expressions
        } catch {
            logger.warn(`[FlowGraphAdapter] Condition eval failed for step '${stepId}': ${expression}`);
            return false;
        }
    }
}
