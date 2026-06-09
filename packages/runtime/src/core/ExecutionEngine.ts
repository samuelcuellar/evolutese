import { Intent } from "./IntentManager";
import { IStateManager } from "./StateManager";
import { AuditLogger } from "./AuditLogger";
import { type AgentResolver, getAgentResolver } from "../utils/AgentResolver";
import type { ActionRunner } from "./FlowExecutor";
import {
  AgentDefinition,
  AgentActionDefinition,
  AgentIntentDefinition,
  ConnectorExecutionContext,
  parameterResolver,
  logger,
  type ExecutionTraceEvent,
  humanize
} from "../shared/index";
import { GraphExecutor } from "../graph/GraphExecutor";
import { FlowGraphAdapter } from "../graph/adapters/FlowGraphAdapter";

/**
 * ExecutionEngine - Pure orchestration module
 * 
 * STRICT RULES:
 * - ONLY orchestrates execution (read plan → call connectors → return results)
 * - NO validation (ValidationEngine handles this)
 * - NO negotiation (NegotiationEngine handles this)
 * - NO custom logging (only AuditLogger.logExecution)
 * - ONLY side effects: StateManager.updateState() and AuditLogger.logExecution()
 */
export class ExecutionEngine {
  constructor(
    private stateManager: IStateManager,
    private auditLogger: AuditLogger,
    private agentResolver: AgentResolver = getAgentResolver(),
    private connectorExecutor?: {
      execute(connectorName: string, params: any, context?: any): Promise<any>,
      executeAgent?(agentId: string, actionId: string, input: Record<string, any>): Promise<any>
    }
  ) { }

  /**
   * Executes an intent action with proper state management and audit logging
   */
  async executeAction(executionId: string, intent: Intent, onEvent?: (event: ExecutionTraceEvent) => void, llmConfig?: any): Promise<any> {
    const [agentId, actionId] = String(intent.type).split(".", 2);
    logger.debug(`[ExecutionEngine] Executing action: ${agentId}.${actionId}`, { executionId });

    if (!agentId || !actionId) {
      const message = `Intent type must be agentId.action. Got: ${intent.type}`;
      await this.stateManager.updateState(executionId, "ERROR", {
        result: { error: message }
      });
      await this.auditLogger.logError(executionId, "Invalid intent format", { intentType: intent.type });
      throw new Error(message);
    }

    const agent = this.agentResolver.getAgent(agentId);
    if (!agent) {
      const message = `Agent ${agentId} is not available.`;
      await this.stateManager.updateState(executionId, "ERROR", {
        result: { error: message }
      });
      await this.auditLogger.logError(executionId, "Agent not found", { agentId, intentType: intent.type });
      throw new Error(message);
    }

    try {
      // Update state to EXECUTING
      await this.stateManager.updateState(executionId, "EXECUTING");
      await this.auditLogger.logExecution(executionId, "Execution started", { agentId, action: actionId, params: intent.params });

      // We assume the agent object has a 'definition' property (BaseAgent compatible)
      const definition = agent.definition as AgentDefinition;

      // 1. Check Flows
      if (definition && definition.flows && definition.flows[actionId]) {
        return this.executeFlow(agentId, actionId, definition.flows[actionId], intent.params || {}, executionId, { llmConfig }, onEvent);
      }

      // 2. Check Actions
      const actionDef = definition.actions?.find(a => a.id === actionId);
      if (actionDef) {
        const result = await this.executeActionDefinition(agentId, actionId, actionDef, intent.params || {}, onEvent, llmConfig);
        await this.stateManager.updateState(executionId, "DONE", { result });
        await this.auditLogger.logExecution(executionId, "Action execution completed", { agentId, action: actionId });
        return result;
      }

      // 3. Check Intents
      const intentDef = definition.intents?.find(i => i.name === actionId);
      if (intentDef) {
        const result = await this.executeIntentDefinition(agentId, actionId, intentDef, definition, intent.params || {}, executionId, onEvent, llmConfig);
        await this.stateManager.updateState(executionId, "DONE", { result });
        await this.auditLogger.logExecution(executionId, "Intent execution completed", { agentId, action: actionId });
        return result;
      }

      throw new Error(`Agent '${agentId}' does not define an action, flow, or intent with id '${actionId}'`);

    } catch (error) {
      // Update state to ERROR
      const errorMessage = error instanceof Error ? error.message : String(error);

      logger.info(`[ExecutionEngine] Execution ERROR: ${errorMessage}`, { agentId, action: actionId });
      await this.stateManager.updateState(executionId, "ERROR", { result: { error: errorMessage } });
      await this.auditLogger.logError(executionId, "Execution failed", { agentId, action: actionId, error: errorMessage });

      throw error;
    }
  }

  private async executeFlow(agentId: string, actionId: string, flow: any, params: Record<string, any>, executionId: string, metadata?: Record<string, any>, onEvent?: (event: ExecutionTraceEvent) => void) {
    const runner: ActionRunner = {
      execute: async (targetActionId: string, stepParams: Record<string, any>, context?: any) => {
        const llmCtx = { ...context, metadata: { ...context?.metadata, llmConfig: metadata?.llmConfig } };

        // 0. LLM shorthand: "llm" or "llm.verb"
        if (targetActionId === "llm" || targetActionId.startsWith("llm.")) {
          if (!this.connectorExecutor) throw new Error("ConnectorExecutor not initialized");
          return this.connectorExecutor.execute("llm", stepParams, llmCtx);
        }

        // 1. Fully qualified agent action: "agent.action"
        if (targetActionId.includes(".")) {
          const [potentialAgentId] = targetActionId.split(".");
          const targetAgent = this.agentResolver.getAgent(potentialAgentId);

          if (targetAgent) {
            const subIntent: Intent = { type: targetActionId, params: stepParams };
            const subExecutionId = await this.stateManager.createExecutionContext(
              agentId,
              targetActionId,
              stepParams
            );
            return this.executeAction(subExecutionId, subIntent, onEvent, metadata?.llmConfig);
          }
        }

        // 2. Local action on current agent
        const agent = this.agentResolver.getAgent(agentId);
        const definition = agent?.definition as AgentDefinition;
        const localAction = definition?.actions?.find(a => a.id === targetActionId);

        if (localAction) {
          const fullActionId = `${agentId}.${targetActionId}`;
          const subIntent: Intent = { type: fullActionId, params: stepParams };
          const subExecutionId = await this.stateManager.createExecutionContext(
            agentId,
            fullActionId,
            stepParams
          );
          return this.executeAction(subExecutionId, subIntent, onEvent, metadata?.llmConfig);
        }

        // 3. Fallback: Connector (e.g. "db", "llm")
        if (this.connectorExecutor) {
          logger.debug(`[ExecutionEngine] Delegating '${targetActionId}' to ConnectorExecutor`, { params: stepParams });
          return this.connectorExecutor.execute(targetActionId, stepParams, { ...context, metadata: { ...context?.metadata, llmConfig: metadata?.llmConfig } });
        }

        throw new Error(`Unknown action or connector '${targetActionId}' for agent '${agentId}'`);
      }
    };

    const tenantId = params.tenantId || params._metadata?.tenantId;
    const flowMetadata = {
      ...(params._metadata || {}),
      ...(metadata || {}),
      ...(tenantId ? { tenantId } : {})
    };

    const { container, registry, conditions } = FlowGraphAdapter.convert(
      flow,
      params,
      executionId,
      runner,
      flowMetadata
    );

    const graphExecutor = new GraphExecutor(registry, conditions);
    const graphResult = await graphExecutor.execute(container, {
      maxIterations: 500,
      onEvent: onEvent ? (e) => {
        if (e.type === 'NODE_COMPLETE' && e.nodeId?.startsWith('step_')) {
          const stepId = e.nodeId.slice(5); // strip "step_"
          onEvent({ type: 'STEP_COMPLETE', stepId, agentId, message: `${stepId} finished`, timestamp: new Date().toISOString() });
        }
      } : undefined
    });

    if (graphResult.status !== 'completed') {
      throw new Error(`Flow execution failed with status '${graphResult.status}'` + (graphResult.error ? `: ${graphResult.error.message}` : ''));
    }

    // Return the last step's output
    const stepOutputs = graphResult.data.steps as Record<string, any>;
    const lastKey = flow.steps[flow.steps.length - 1]?.id;
    const result = lastKey ? stepOutputs[lastKey] : stepOutputs;

    await this.stateManager.updateState(executionId, "DONE", { result });
    await this.auditLogger.logExecution(executionId, "Flow execution completed", { agentId, action: actionId, resultType: typeof result });
    return result;
  }

  private async executeActionDefinition(
    agentId: string,
    actionId: string,
    action: AgentActionDefinition,
    input: Record<string, any>,
    onEvent?: (event: ExecutionTraceEvent) => void,
    llmConfig?: any
  ): Promise<any> {
    const tenantId = input.tenantId || input._metadata?.tenantId;
    const context: ConnectorExecutionContext = {
      agent: agentId,
      action: actionId,
      intent: `${agentId}.${actionId}`,
      input,
      metadata: {
        ...(input._metadata || {}),
        ...(tenantId ? { tenantId } : {}),
        llmConfig
      }
    };

    // Resolve parameters using shared ParameterResolver
    // Priority: action.params (template) -> input
    // If action.params is provided, we resolve it against input.
    // If not, we use input directly. 
    // Logic migrated from BaseAgent:
    const templateParams = action.params ?? {};

    // Resolve template params using input context
    const resolvedDefaults =
      templateParams && Object.keys(templateParams).length > 0
        ? parameterResolver.resolveObject(templateParams, { input })
        : {};

    // Merge: Connector Config + Input + Resolved Defaults (Template overrides input for specific keys)
    // This allows the flow to pass dynamic params that flow through to the connector
    const mergedParams = { ...((action as any).connector_config || {}), ...input, ...resolvedDefaults };

    const fullyResolvedParams = parameterResolver.prune(
      parameterResolver.resolveObject(mergedParams, context)
    );

    // Handle cross-agent call
    if (action.agent && action.action) {
      if (!this.connectorExecutor || !this.connectorExecutor.executeAgent) {
        throw new Error("ConnectorExecutor with executeAgent support required for cross-agent calls");
      }

      const childResult = await this.connectorExecutor.executeAgent(action.agent, action.action, {
        ...fullyResolvedParams,
        _metadata: {
          callingAgent: agentId,
          tenantId: input.tenantId // Propagation of tenantId assumed
        }
      });

      // Extract result vs view
      if (childResult && typeof childResult === 'object' && 'view' in childResult) {
        return childResult.view?.rows || childResult.view?.result || childResult;
      }
      return childResult;
    }

    // Handle connector-based action
    if (!action.connector) {
      if (action.agent || action.workflow) {
        throw new Error("Workflow/Agent action not fully supported or misconfigured.");
      }
      throw new Error(`Action '${actionId}' must specify 'connector', 'agent', or 'workflow'`);
    }

    if (!this.connectorExecutor) {
      throw new Error("ConnectorExecutor not initialized in ExecutionEngine");
    }

    logger.debug(`[ExecutionEngine] Executing action '${actionId}'`, { connector: action.connector, params: fullyResolvedParams });

    if (onEvent) {
      onEvent({
        type: 'STEP_START',
        agentId,
        stepId: actionId,
        message: `Executing ${humanize(action.connector)}...`,
        timestamp: new Date().toISOString()
      });
    }

    const result = await this.connectorExecutor.execute(action.connector, fullyResolvedParams, context);

    if (onEvent) {
      onEvent({
        type: 'STEP_COMPLETE',
        agentId,
        stepId: actionId,
        message: `Connector ${humanize(action.connector)} completed`,
        data: result,
        timestamp: new Date().toISOString()
      });
    }

    return result;
  }

  private async executeIntentDefinition(
    agentId: string,
    intentId: string,
    intent: AgentIntentDefinition,
    definition: AgentDefinition,
    input: Record<string, any>,
    executionId: string, // Used for logging if needed
    onEvent?: (event: ExecutionTraceEvent) => void,
    llmConfig?: any
  ): Promise<any> {
    // Support 'workflow' intents (which are inline flows with a pipeline)
    if (intent.type === "workflow") {
      const flowMeta = { preferredView: intent.preferred_view, llmConfig };

      let flowResult: any;
      if (intent.flow) {
        const flowDef = definition.flows?.[intent.flow];
        if (!flowDef) {
          throw new Error(`Intent '${intentId}' references unknown flow '${intent.flow}'`);
        }
        flowResult = await this.executeFlow(agentId, intentId, flowDef, input, executionId, flowMeta, onEvent);
      } else if (intent.steps?.length) {
        flowResult = await this.executeFlow(agentId, intentId, { steps: intent.steps }, input, executionId, flowMeta, onEvent);
      } else {
        throw new Error(`Workflow intent '${agentId}.${intentId}' must define either 'flow' or 'steps'`);
      }

      return flowResult;
    }

    if (intent.type !== "llm") {
      throw new Error(`Unsupported intent type '${intent.type}' for agent '${agentId}'`);
    }

    // Validate Input
    this.validateIntentInput(agentId, intent, input);

    // Prompt Resolution
    const promptTemplate = intent.prompt || definition.description || "";
    if (!promptTemplate) throw new Error(`Intent '${agentId}.${intent.name}' must define a prompt`);

    const resolvedPrompt = parameterResolver.resolveString(promptTemplate, input);

    const context: ConnectorExecutionContext = {
      agent: agentId,
      action: intentId,
      intent: `${agentId}.${intentId}`,
      input,
      metadata: {
        intentType: intent.type,
        preferredView: (intent as any).preferred_view,
        llmConfig
      },
    };

    if (!this.connectorExecutor) {
      throw new Error("ConnectorExecutor not initialized in ExecutionEngine");
    }

    if (onEvent) {
      onEvent({
        type: 'STEP_START',
        agentId,
        stepId: intentId,
        message: `Calling LLM`,
        timestamp: new Date().toISOString()
      });
    }

    // Execute LLM as a connector
    const llmResult = await this.connectorExecutor.execute(
      "llm",
      {
        prompt: resolvedPrompt,
        description: intent.description ?? definition.description,
        input,
        outputSchema: intent.output_schema,
        model: intent.model || process.env.OPENAI_MODEL,
        temperature: intent.temperature,
        maxTokens: intent.max_tokens,
      },
      context
    );

    if (onEvent) {
      onEvent({
        type: 'STEP_COMPLETE',
        agentId,
        stepId: intentId,
        message: `Decision finalized`,
        data: { type: "llm_intent", output: llmResult },
        timestamp: new Date().toISOString()
      });
    }

    // Logic for next_action
    const nextInput = { ...input, result: llmResult };
    if (typeof llmResult === "object" && llmResult !== null) {
      Object.assign(nextInput, llmResult);
    }

    const payload: Record<string, any> = {
      type: "llm_intent",
      intent: `${agentId}.${intentId}`,
      output: llmResult,
      fields: nextInput,
    };

    if (intent.next_action) {
      try {
        // Create sub-execution for next action
        const nextActionId = intent.next_action;
        const subExecutionId = await this.stateManager.createExecutionContext(
          agentId, nextActionId, nextInput
        );
        const subIntent: Intent = {
          type: nextActionId.includes(".") ? nextActionId : `${agentId}.${nextActionId}`,
          params: nextInput
        };

        const nextResult = await this.executeAction(subExecutionId, subIntent, onEvent, llmConfig);
        payload.nextAction = {
          id: subIntent.type,
          result: nextResult
        };
      } catch (error) {
        logger.warn(`[ExecutionEngine] next_action execution failed for ${intent.next_action}`, { error });
        payload.nextAction = {
          id: intent.next_action,
          error: error instanceof Error ? error.message : String(error)
        };
      }
    }

    return payload;
  }

  private validateIntentInput(agentId: string, intent: AgentIntentDefinition, input: Record<string, any>): void {
    const schema = intent.input_schema;
    if (!schema || typeof schema !== "object" || !schema.required) return;

    const required = Array.isArray(schema.required) ? schema.required : [];
    for (const field of required) {
      if (input[field as string] === undefined || input[field as string] === null || input[field as string] === '') {
        throw new Error(`Intent '${agentId}.${intent.name}' requires input field '${field}'`);
      }
    }
  }

}

/**
 * Utility function to resolve agent for intent type
 */
export function resolveAgentForIntent(intentType: string, agentResolver: AgentResolver = getAgentResolver()) {
  const [agentId] = String(intentType).split(".", 2);
  return agentResolver.getAgent(agentId) || null;
}
