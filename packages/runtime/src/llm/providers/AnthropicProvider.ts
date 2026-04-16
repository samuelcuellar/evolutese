import Anthropic from "@anthropic-ai/sdk";
import { logger } from "../../shared/index";
import { LLMProvider, LLMRequest, LLMResponse } from "../types";

export class AnthropicProvider implements LLMProvider {
    public name = "anthropic";
    private client: Anthropic | null = null;
    private defaultModel = "claude-3-5-sonnet-20240620";

    configure(config: Record<string, any>): void {
        if (config.apiKey) {
            this.client = new Anthropic({ apiKey: config.apiKey });
        }
        if (config.model) {
            this.defaultModel = config.model;
        }
    }

    constructor(apiKey?: string, model?: string) {
        if (apiKey) this.configure({ apiKey, model });
    }

    async generate(request: LLMRequest): Promise<LLMResponse> {
        if (!this.client) {
            throw new Error("AnthropicProvider is not configured. Missing API Key.");
        }

        const { prompt, systemPrompt, temperature, maxTokens, model, history } = request;
        const finalModel = model || this.defaultModel;

        const messages: any[] = [];
        if (history) {
            messages.push(...history.map(h => ({ role: h.role === 'assistant' ? 'assistant' : 'user', content: h.content })));
        }
        if (prompt) {
            messages.push({ role: "user", content: prompt });
        }

        try {
            const response = await this.client.messages.create({
                model: finalModel,
                max_tokens: maxTokens || 1024,
                system: systemPrompt,
                messages,
                temperature: temperature ?? 0.7,
            });

            // Handle content blocks
            const content = response.content
                .filter(block => block.type === 'text')
                .map(block => (block as any).text)
                .join('\n');

            return {
                content,
                usage: {
                    totalTokens: response.usage.input_tokens + response.usage.output_tokens,
                    promptTokens: response.usage.input_tokens,
                    completionTokens: response.usage.output_tokens,
                }
            };

        } catch (error) {
            logger.error("[AnthropicProvider] Generation failed", { error });
            throw error;
        }
    }
}
