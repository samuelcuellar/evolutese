import { ThreadMessage, ToolCall, logger, type IPresenter } from "../shared/index";
import { threadManager, IThreadManager } from "./ThreadManager";
import { getAgentResolver, AgentResolver } from "../utils/AgentResolver";
import { ExecutionEngine } from "./ExecutionEngine";
import { Intent } from "./IntentManager";
import stateManager, { IStateManager } from "./StateManager";
import { LLMService } from "../llm/index";
import { HeadlessPresenter } from "../presenter/HeadlessPresenter";

export interface OrchestrationContext {
    threadId: string;
    tenantId: string;
    userId?: string;
    text: string;
}

export class AgenticOrchestrator {
    private maxIterations: number;

    private presenter: IPresenter;

    constructor(
        private threadMgr: IThreadManager = threadManager,
        private executionEngine: ExecutionEngine,
        private stateMgr: IStateManager = stateManager,
        private resolver: AgentResolver = getAgentResolver(),
        presenter?: IPresenter,
        maxIterations?: number
    ) {
        this.presenter = presenter ?? new HeadlessPresenter();
        this.maxIterations = maxIterations ?? 5;
    }

    // ── Confirmation helpers ──────────────────────────────────────────────────

    private static CONFIRMATION_WORDS = new Set([
        'yes', 'yep', 'yeah', 'ok', 'okay', 'sure', 'confirm', 'proceed',
        'go ahead', 'do it', 'finalize', 'send it', 'continue', 'affirmative',
    ]);

    private static isConfirmation(text: string): boolean {
        return AgenticOrchestrator.CONFIRMATION_WORDS.has(text.toLowerCase().trim());
    }

    private static PENDING_PREFIX = '__PENDING_ACTION__:';
    private static CONSUMED_PREFIX = '__PENDING_CONSUMED__:';

    private async storePendingAction(threadId: string, action: { action: string; params: any }): Promise<void> {
        await this.threadMgr.addMessage(threadId, {
            role: 'system',
            content: `${AgenticOrchestrator.PENDING_PREFIX}${JSON.stringify(action)}`,
        });
    }

    private async consumePendingAction(threadId: string, messages: ThreadMessage[]): Promise<{ action: string; params: any } | null> {
        // Find the most recent pending action message
        const pendingMsg = [...messages].reverse().find(
            m => m.role === 'system' && m.content?.startsWith(AgenticOrchestrator.PENDING_PREFIX)
        );
        if (!pendingMsg?.content) return null;

        // Check it hasn't already been consumed
        const consumedAfter = messages.some(
            m => m.role === 'system' &&
                m.content?.startsWith(AgenticOrchestrator.CONSUMED_PREFIX) &&
                m.content.includes(pendingMsg.id)
        );
        if (consumedAfter) return null;

        try {
            const action = JSON.parse(pendingMsg.content.slice(AgenticOrchestrator.PENDING_PREFIX.length));
            // Mark as consumed
            await this.threadMgr.addMessage(threadId, {
                role: 'system',
                content: `${AgenticOrchestrator.CONSUMED_PREFIX}${pendingMsg.id}`,
            });
            return action;
        } catch {
            return null;
        }
    }

    // ── Main handler ──────────────────────────────────────────────────────────

    public async handleInteraction(
        ctx: OrchestrationContext,
        llmConfig: any,
        onEvent?: (event: any) => void
    ): Promise<any> {
        const { threadId, tenantId, userId, text } = ctx;

        await this.threadMgr.getOrCreateThread(threadId, tenantId, userId);

        // Append user's input
        await this.threadMgr.addMessage(threadId, {
            role: "user",
            content: text
        });

        // ── Pending action: user is confirming a next_action suggestion ─────────
        if (AgenticOrchestrator.isConfirmation(text)) {
            const messages = await this.threadMgr.getThreadContext(threadId, text);
            const pending = await this.consumePendingAction(threadId, messages);
            if (pending) {
                return this.executePendingAction(pending, threadId, tenantId, onEvent, llmConfig);
            }
        }

        let iterations = 0;
        let lastExecutionResult: any = null;
        let lastIntent: Intent | null = null;
        let lastExecutionId: string | null = null;

        // Core ReAct Loop
        while (iterations < this.maxIterations) {
            iterations++;

            // Build context
            const messages = await this.threadMgr.getThreadContext(threadId, text);
            const tools = await this.discoverTools(tenantId, messages);

            // Ask LLM
            const llmResponse = await this.callLLM(messages, tools, llmConfig, onEvent);

            if (!llmResponse.tool_calls || llmResponse.tool_calls.length === 0) {
                // LLM responded with text only — no tool call
                const assistantMessage = await this.threadMgr.addMessage(threadId, {
                    role: "assistant",
                    content: llmResponse.content
                });

                if (onEvent) {
                    onEvent({ type: 'STEP_COMPLETE', stepId: "llm_orchestrator", message: "Final response generated." });
                }

                if (lastExecutionResult && lastIntent && lastExecutionId) {
                    // LLM wrapped up after executing an action — present the result
                    const [agentId, intentId] = lastIntent.type.split(".");
                    const agentConfig = await this.resolver.getAgentConfig(agentId);
                    const intentConfig = agentConfig?.intents.get(intentId || "");
                    const outputSchema = intentConfig?.outputSchema;

                    const presentedResult = await this.presenter.presentExecutionResult(
                        lastExecutionId,
                        lastIntent,
                        lastExecutionResult,
                        null,
                        outputSchema
                    );

                    // Set message and preferredView on the presented result — never on the
                    // raw execution result which may be a shared DB reference or an array.
                    if (presentedResult?.view) {
                        if (assistantMessage.content) {
                            presentedResult.view.message = assistantMessage.content;
                        }
                        const preferredView = (intentConfig as any)?.preferredView ?? (intentConfig as any)?.preferred_view;
                        if (preferredView) {
                            presentedResult.view.preferredView = preferredView;
                        }
                    }

                    // If the presented view has a suggestedAction (from next_action in YAML),
                    // store it as a pending action so "yes" in chat can trigger it.
                    const suggestedAction = presentedResult?.view?.suggestedAction;
                    if (suggestedAction?.id) {
                        const qualifiedAction = suggestedAction.id.includes('.')
                            ? suggestedAction.id
                            : `${agentId}.${suggestedAction.id}`;
                        await this.storePendingAction(threadId, {
                            action: qualifiedAction,
                            params: { draft: lastExecutionResult },
                        });
                    }

                    return presentedResult;
                }

                // LLM responded with text and no action — it's asking the user for input
                return {
                    status: "waiting_for_input",
                    question: assistantMessage.content || "",
                    threadId,
                };
            }

            // Check for ask_user tool call before dispatching to agents
            const askUserCall = llmResponse.tool_calls.find(
                (tc: any) => tc.function.name === "ask_user"
            );
            if (askUserCall) {
                let question = "";
                try {
                    const args = JSON.parse(askUserCall.function.arguments);
                    question = args.question || "";
                } catch { /* ignore parse error */ }

                await this.threadMgr.addMessage(threadId, {
                    role: "assistant",
                    content: question,
                });

                if (onEvent) {
                    onEvent({ type: 'STEP_COMPLETE', stepId: "ask_user", message: question });
                }

                return {
                    status: "waiting_for_input",
                    question,
                    threadId,
                };
            }

            // We have tool calls. Handle them (concurrently if LLM specified multiple, though typical ReAct does 1 by 1)
            await this.threadMgr.addMessage(threadId, {
                role: "assistant",
                content: llmResponse.content || null,
                tool_calls: llmResponse.tool_calls
            });

            let formFillResult: any = null;
            for (const toolCall of llmResponse.tool_calls) {
                try {
                    const execResponse = await this.executeToolCall(toolCall, threadId, tenantId, onEvent, llmConfig);
                    lastExecutionResult = execResponse.result;
                    lastIntent = execResponse.intent;
                    lastExecutionId = execResponse.executionId;

                    // Store result in thread
                    await this.threadMgr.addMessage(threadId, {
                        role: "tool",
                        content: typeof execResponse.result === 'object' ? JSON.stringify(execResponse.result) : String(execResponse.result),
                        tool_call_id: toolCall.id,
                        name: toolCall.function.name
                    });

                    // fill_form signals that the UI form has been populated — stop immediately.
                    // When the intent uses next_action, __fill_form__ lives in
                    // execResponse.result.nextAction.result (not at the top level).
                    const _r = execResponse.result as any;
                    const _fillResult = _r?.__fill_form__
                        ? _r
                        : _r?.nextAction?.result?.__fill_form__
                            ? _r.nextAction.result
                            : null;
                    if (_fillResult) {
                        formFillResult = _fillResult;
                        break;
                    }
                } catch (error) {
                    // Guardrail triggered or execution failed: Reject Action to LLM so it learns
                    const errorMessage = `Action rejected: ${error instanceof Error ? error.message : String(error)}`;
                    logger.warn(`[AgenticOrchestrator] Tool call ${toolCall.function.name} failed: ${errorMessage}`);
                    await this.threadMgr.addMessage(threadId, {
                        role: "tool",
                        content: JSON.stringify({ error: errorMessage }),
                        tool_call_id: toolCall.id,
                        name: toolCall.function.name
                    });
                }
            }

            if (formFillResult) {
                return {
                    status: "form_filled",
                    threadId,
                    result: formFillResult,
                };
            }

            // Continue loop...
        }

        throw new Error("Agentic ReAct loop reached maximum iterations without completing.");
    }

    private async discoverTools(tenantId: string, messages: ThreadMessage[]): Promise<Array<{ type: "function"; function: any }>> {
        let agents: string[] = [];
        if (this.resolver.listTenantAgentIds) {
            agents = await this.resolver.listTenantAgentIds(tenantId);
        } else if (this.resolver.listAgentIds) {
            agents = this.resolver.listAgentIds();
        }

        // Contextual Pruning: Rank agents based on thread context
        const fullContext = messages.map(m => m.content).join(" ").toLowerCase();
        const tokens = new Set(fullContext.split(/[^a-z0-9]+/i).map(t => t.trim()).filter(Boolean));

        const scoredAgents = await Promise.all(
            agents.map(async id => {
                const config = await this.resolver.getAgentConfig(id);
                const agent = this.resolver.getAgent(id);
                if (!config || !agent) return { id, score: -1 };

                let score = 0;
                const textToScore = [
                    config.name,
                    config.description,
                    ...(config.intents ? Array.from(config.intents.values()).map(i => `${i.name} ${i.description}`) : [])
                ].join(" ").toLowerCase();

                const parts = textToScore.split(/[^a-z0-9]+/i).filter(Boolean);
                for (const part of parts) {
                    if (tokens.has(part) || tokens.has(`${part}s`)) score += 1;
                }
                return { id, score };
            })
        );

        const filteredScoredAgents = scoredAgents
            .filter(a => a.score >= 0)
            .sort((a, b) => b.score - a.score);

        // Keep Top 3 highest scoring agents to avoid tool bloat but preserve swarming
        const topAgents = filteredScoredAgents.slice(0, 3).map(a => a.id);

        const tools: Array<{ type: "function"; function: any }> = [];

        for (const agentId of topAgents) {
            const agent = this.resolver.getAgent(agentId);
            if (!agent) continue;

            // Add Intentes/Flows as Tools
            const intents = typeof agent.listIntents === 'function' ? agent.listIntents() : (agent.definition?.intents || []);
            for (const intent of intents) {
                tools.push(this.formatIntentAsTool(agentId, intent));
            }

            // Add Actions directly as Tools
            const actions = typeof agent.listActions === 'function' ? agent.listActions() : (agent.definition?.actions || []);
            for (const action of actions) {
                tools.push(this.formatActionAsTool(agentId, action));
            }
        }
        // Always include ask_user so the LLM can explicitly request input
        tools.push({
            type: "function",
            function: {
                name: "ask_user",
                description: "Ask the user a clarifying question when required context is missing and cannot be inferred. Use this instead of guessing.",
                parameters: {
                    type: "object",
                    properties: {
                        question: { type: "string", description: "The question to ask the user" }
                    },
                    required: ["question"]
                }
            }
        });

        logger.debug(`[AgenticOrchestrator] Discovered ${tools.length} tools (incl. ask_user)`);
        return tools;
    }

    private formatIntentAsTool(agentId: string, intent: any) {
        // Generate a robust schema representation
        return {
            type: "function" as const,
            function: {
                name: `${agentId}__intent__${intent.name}`,
                description: intent.description || `Flow to ${intent.name}`,
                parameters: intent.input_schema || { type: "object", properties: {}, required: [] }
            }
        };
    }

    private formatActionAsTool(agentId: string, action: any) {
        // Extract required parameters implicitly by required_context if present
        const required = action.required_context || [];

        const parametersSchema: any = { type: "object", properties: {}, required };
        if (action.required_context) {
            for (const req of action.required_context) {
                parametersSchema.properties[req] = { type: "string", description: `Required field: ${req}` };
            }
        }

        return {
            type: "function" as const,
            function: {
                name: `${agentId}__action__${action.id}`,
                description: action.description || `Execute action ${action.id} via ${action.connector}`,
                parameters: parametersSchema
            }
        };
    }

    private async callLLM(messages: ThreadMessage[], tools: any[], llmConfig: any, onEvent?: (e: any) => void) {
        const providerId = llmConfig?.providerId || 'openai';
        const apiKey = llmConfig?.apiKey || process.env.OPENAI_API_KEY;
        const model = llmConfig?.modelId || (providerId === 'openai' ? process.env.OPENAI_MODEL || "gpt-4o" : undefined);

        if (!apiKey) throw new Error("LLM configured without API KEY in Orchestrator.");

        logger.debug(`[AgenticOrchestrator] Using LLM provider: ${providerId}, model: ${model}`);

        const client = LLMService.createFromConfig(providerId, { apiKey, model });

        const basePrompt = `You are a helpful AI agent orchestrating a system of specialized agents.
You have access to tools that let you read and modify application state.
You MUST use these tools to perform actions on behalf of the user. Never claim to have completed an action or made a change unless you have successfully invoked the corresponding tool and received confirmation in this thread.
CRITICAL: Never invent, guess, or fabricate parameter values such as IDs, codes, names, or quantities. Only pass values the user explicitly stated or that you received from a prior tool result. If a required parameter is unknown, use ask_user to request it.
Context continuity: scan the ENTIRE conversation history before building any tool call. A value mentioned by the user in turn 1 is just as valid as one in the latest turn — combine information from all turns into a single tool call. Never ask the user for a value they already provided in any earlier message.
Act immediately: call the appropriate tool in the same response turn where you decide to act. Do not produce an intermediate text turn describing what you are about to do.`;

        const systemPrompt = llmConfig?.systemPromptSuffix
            ? `${basePrompt}\n\n${llmConfig.systemPromptSuffix}`
            : basePrompt;


        const mappedHistory = messages.map(m => {
            // Convert custom format to classic OpenAI format
            return {
                role: m.role as any,
                content: m.content || "",
                tool_calls: m.tool_calls,
                tool_call_id: m.tool_call_id,
                name: m.name
            };
        });

        if (onEvent) {
            onEvent({ type: 'STEP_START', stepId: "llm_orchestrator", message: "Thinking..." });
        }

        const res = await client.generate({
            model,
            prompt: "", // Prompt is handled in history array usually, but LLMService interface currently takes `prompt: string` and `history`
            systemPrompt,
            history: mappedHistory,
            tools
        });

        logger.debug(`[AgenticOrchestrator] Received LLM generate response:`, { hasToolCalls: !!res.tool_calls });

        if (onEvent) {
            onEvent({ type: 'STEP_COMPLETE', stepId: "llm_orchestrator", message: "Decision made." });
        }

        return {
            content: res.content,
            tool_calls: res.tool_calls || []
        };
    }

    private async executePendingAction(
        pending: { action: string; params: any },
        threadId: string,
        tenantId: string,
        onEvent?: (e: any) => void,
        llmConfig?: any
    ): Promise<any> {
        const [agentId, actionId] = pending.action.split('.');
        const intent: Intent = {
            type: pending.action,
            params: { ...pending.params, tenantId },
        };

        const executionId = await this.stateMgr.createExecutionContext(agentId, actionId, intent.params);
        const result = await this.executionEngine.executeAction(executionId, intent, onEvent, llmConfig);

        await this.threadMgr.addMessage(threadId, { role: 'assistant', content: `${actionId.replace(/_/g, ' ')} completed.` });

        const agentConfig = await this.resolver.getAgentConfig(agentId);
        const intentConfig = agentConfig?.intents.get(actionId);

        return this.presenter.presentExecutionResult(
            executionId,
            intent,
            result,
            null,
            intentConfig?.outputSchema
        );
    }

    private async executeToolCall(toolCall: ToolCall, threadId: string, tenantId: string, onEvent?: (e: any) => void, llmConfig?: any): Promise<any> {
        // toolCall.function.name is like "agentId__action__actionId" or "agentId__intent__intentId"
        const nameParts = toolCall.function.name.split("__");
        if (nameParts.length !== 3) {
            throw new Error("Malformed tool name.");
        }

        const agentId = nameParts[0];
        const type = nameParts[1];
        const actionId = nameParts[2];

        let parsedArgs: any = {};
        try {
            parsedArgs = JSON.parse(toolCall.function.arguments);
        } catch (e) {
            throw new Error("Failed to parse tool arguments.");
        }

        // REQUIRED CONTEXT GUARDRAIL (AgenticOrchestrator enforces this locally)
        const agent = this.resolver.getAgent(agentId);
        if (type === "action") {
            const actionDef = agent?.definition?.actions?.find((a: any) => a.id === actionId);
            if (actionDef && actionDef.required_context) {
                for (const req of actionDef.required_context) {
                    if (parsedArgs[req] === undefined || parsedArgs[req] === null || parsedArgs[req] === "") {
                        throw new Error(`Missing required_context: '${req}' is required to call this tool.`);
                    }
                }
            }
        }

        // Map to the ExecutionEngine
        const fullActionName = `${agentId}.${actionId}`;
        const intent: Intent = {
            type: fullActionName,
            params: { ...parsedArgs, tenantId } // Include tenantId
        };

        // Sincronización Doble: Crear el ExecutionContext en el StateManager para la UI
        const executionId = await this.stateMgr.createExecutionContext(agentId, actionId, intent.params);

        // Execute
        const result = await this.executionEngine.executeAction(executionId, intent, onEvent, llmConfig);
        return { result, intent, executionId };
    }
}
