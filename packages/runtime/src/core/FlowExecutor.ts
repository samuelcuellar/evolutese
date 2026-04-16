import {
    type AgentFlow,
    type FlowStep,
    type ConnectorExecutionContext,
    logger,
    parameterResolver,
    type ExecutionTraceEvent,
    humanize
} from "../shared/index";

export interface ActionRunner {
    execute(actionId: string, params: Record<string, any>, context?: any): Promise<any>;
}

export class FlowExecutor {
    constructor(
        private runner: ActionRunner,
        private agentId: string,
        private executionId?: string
    ) { }

    async execute(
        flow: AgentFlow,
        input: Record<string, any>,
        metadata?: Record<string, any>,
        onEvent?: (event: ExecutionTraceEvent) => void
    ): Promise<any> {
        // Flat context: input fields + step outputs keyed by step id
        const steps: Record<string, any> = {};

        let currentStepId: string | undefined = flow.steps[0]?.id;

        while (currentStepId) {
            const step = flow.steps.find(s => s.id === currentStepId);
            if (!step) {
                throw new Error(`[FlowExecutor] Step '${currentStepId}' not found in agent '${this.agentId}'`);
            }

            // Resolution context: input fields + previous step outputs
            const ctx = { ...input, ...steps, metadata };

            // Evaluate condition guard — skip step (don't fail) if false
            if (step.condition) {
                const conditionStr = parameterResolver.resolveString(step.condition, ctx);
                if (!this.evalCondition(conditionStr, ctx, step.id)) {
                    logger.debug(`[FlowExecutor] Skipping step '${step.id}' (condition false)`, { agentId: this.agentId });
                    currentStepId = this.nextStepId(step, flow);
                    continue;
                }
            }

            logger.debug(`[FlowExecutor] Executing step '${step.id}'`, { agentId: this.agentId });

            if (onEvent) {
                onEvent({
                    type: 'STEP_START',
                    stepId: step.id,
                    agentId: this.agentId,
                    message: `${humanize(step.id)}...`,
                    timestamp: new Date().toISOString()
                });
            }

            let result: any;
            try {
                result = await this.executeStep(step, ctx, metadata);
            } catch (error) {
                if (step.continue_on_error) {
                    const msg = error instanceof Error ? error.message : String(error);
                    logger.warn(`[FlowExecutor] Step '${step.id}' failed (continue_on_error)`, { error: msg });
                    result = { error: msg };
                } else {
                    throw error;
                }
            }

            // Store result flat — accessible as {{step_id.field}} in subsequent steps
            steps[step.id] = result;

            if (onEvent) {
                onEvent({
                    type: 'STEP_COMPLETE',
                    stepId: step.id,
                    agentId: this.agentId,
                    message: `${humanize(step.id)} finished`,
                    data: result,
                    timestamp: new Date().toISOString()
                });
            }

            currentStepId = this.nextStepId(step, flow);
        }

        const lastStepId = Object.keys(steps).pop();
        const finalResult = lastStepId ? steps[lastStepId] : null;
        logger.debug(`[FlowExecutor] Flow complete. Last step: ${lastStepId}`, { agentId: this.agentId });
        return finalResult;
    }

    private async executeStep(
        step: FlowStep,
        ctx: Record<string, any>,
        metadata?: Record<string, any>
    ): Promise<any> {
        const resolvedParams = step.params
            ? parameterResolver.resolveObject(step.params, ctx)
            : { ...ctx };

        const connectorCtx: ConnectorExecutionContext = {
            agent: this.agentId,
            action: step.action,
            intent: `${this.agentId}.${step.action}`,
            input: ctx,
            metadata
        };

        return this.runner.execute(step.action, resolvedParams as Record<string, any>, connectorCtx);
    }

    private nextStepId(step: FlowStep, flow: AgentFlow): string | undefined {
        if (step.next) return step.next;
        const idx = flow.steps.findIndex(s => s.id === step.id);
        return idx >= 0 && idx < flow.steps.length - 1
            ? flow.steps[idx + 1].id
            : undefined;
    }

    private evalCondition(expression: string, ctx: Record<string, any>, stepId: string): boolean {
        try {
            const keys = Object.keys(ctx);
            const values = Object.values(ctx);
            return Boolean(new Function(...keys, `return ${expression};`)(...values)); // NOSONAR
        } catch (error) {
            logger.warn(`[FlowExecutor] Condition eval failed for step '${stepId}': ${expression}`);
            return false;
        }
    }
}
