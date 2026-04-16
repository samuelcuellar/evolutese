import OpenAI from "openai";
import { logger } from "../../shared/index";
import { LLMProvider, LLMRequest, LLMResponse } from "../types";

export class OpenAIProvider implements LLMProvider {
    public name = "openai";
    private client: OpenAI | null = null;
    private defaultModel = "gpt-4o-mini";

    configure(config: Record<string, any>): void {
        if (config.apiKey) {
            this.client = new OpenAI({ apiKey: config.apiKey });
        }
        if (config.model) {
            this.defaultModel = config.model;
        }
    }

    // Allow passing apiKey directly in constructor for server-side initialization
    constructor(apiKey?: string, model?: string) {
        if (apiKey) this.configure({ apiKey, model });
    }

    async generate(request: LLMRequest): Promise<LLMResponse> {
        if (!this.client) {
            throw new Error("OpenAIProvider is not configured. Missing API Key.");
        }

        const { prompt, systemPrompt, outputSchema, temperature, maxTokens, model, history } = request;
        const finalModel = model || this.defaultModel;

        const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];

        if (systemPrompt) {
            messages.push({ role: "system", content: systemPrompt });
        }

        if (history) {
            messages.push(...history as any[]);
        }

        if (prompt) {
            messages.push({ role: "user", content: prompt });
        }

        const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
            model: finalModel,
            messages,
            temperature: temperature ?? 0.7,
            max_tokens: maxTokens,
        };

        if (request.tools && request.tools.length > 0) {
            params.tools = request.tools as any;
            params.tool_choice = "required";
        }

        if (outputSchema) {
            params.response_format = {
                type: "json_schema",
                json_schema: {
                    name: "response_schema",
                    schema: outputSchema
                }
            };
        }

        try {
            const response = await this.client.chat.completions.create(params);
            const message = response.choices[0]?.message;
            const content = message?.content || null;

            let data = undefined;
            if (outputSchema && content) {
                try {
                    data = JSON.parse(content);
                } catch (e) {
                    logger.warn("[OpenAIProvider] Failed to parse JSON response", { content });
                }
            }

            return {
                content,
                data,
                tool_calls: message?.tool_calls as any,
                originalResponse: response,
                usage: response.usage ? {
                    totalTokens: response.usage.total_tokens,
                    promptTokens: response.usage.prompt_tokens,
                    completionTokens: response.usage.completion_tokens,
                } : undefined
            };

        } catch (error) {
            logger.error("[OpenAIProvider] Generation failed", { error });
            throw error;
        }
    }
}
