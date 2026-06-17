import { GoogleGenerativeAI } from "@google/generative-ai";
import { logger } from "../../shared/index";
import { LLMProvider, LLMRequest, LLMResponse } from "../types";

export class GoogleProvider implements LLMProvider {
    public name = "google";
    private genAI: GoogleGenerativeAI | null = null;
    private defaultModel = "gemini-1.5-flash";

    configure(config: Record<string, any>): void {
        if (config.apiKey) {
            this.genAI = new GoogleGenerativeAI(config.apiKey);
        }
        if (config.model) {
            this.defaultModel = config.model;
        }
    }

    constructor(apiKey?: string, model?: string) {
        if (apiKey) this.configure({ apiKey, model });
    }

    async generate(request: LLMRequest): Promise<LLMResponse> {
        if (!this.genAI) {
            throw new Error("GoogleProvider is not configured. Missing API Key.");
        }

        // gemini-2.5-flash + thinkingBudget:0 + tools occasionally returns STOP with empty content
        const MAX_RETRIES = 2;
        let lastError: Error | null = null;
        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            try {
                return await this._generate(request);
            } catch (e: any) {
                lastError = e;
                const isEmptyStop = e?.message?.includes("no text and no function calls");
                if (!isEmptyStop || attempt === MAX_RETRIES) throw e;
                logger.warn(`[GoogleProvider] Empty STOP response, retrying (${attempt + 1}/${MAX_RETRIES})...`);
            }
        }
        throw lastError;
    }

    private async _generate(request: LLMRequest): Promise<LLMResponse> {
        if (!this.genAI) throw new Error("GoogleProvider is not configured. Missing API Key.");
        const { prompt, systemPrompt, temperature, maxTokens, model, history, tools } = request;
        const finalModel = model || this.defaultModel;

        const geminiTools = tools && tools.length > 0 ? [{
            functionDeclarations: tools.map(t => ({
                name: t.function.name,
                description: t.function.description || "",
                parameters: {
                    type: "OBJECT",
                    properties: t.function.parameters?.properties || {},
                    required: t.function.parameters?.required || []
                }
            }))
        }] : undefined;

        try {
            const genModel = this.genAI.getGenerativeModel({
                model: finalModel,
                systemInstruction: systemPrompt,
                tools: geminiTools as any
            });

            // Map history format handling tool calls
            const mappedHistory: any[] = [];
            if (history) {
                for (const h of history) {
                    if (h.role === 'system' || h.role === 'user') {
                        mappedHistory.push({ role: 'user', parts: [{ text: h.content || " " }] });
                    } else if (h.role === 'assistant') {
                        const parts: any[] = [];
                        if (h.content) parts.push({ text: h.content });
                        if (h.tool_calls) {
                            for (const tc of h.tool_calls) {
                                let args = {};
                                try { args = JSON.parse(tc.function.arguments); } catch (_e) { /* ignore parse errors */ }
                                parts.push({
                                    functionCall: {
                                        name: tc.function.name,
                                        args
                                    }
                                });
                            }
                        }
                        if (parts.length > 0) {
                            mappedHistory.push({ role: 'model', parts });
                        }
                    } else if (h.role === 'tool') {
                        mappedHistory.push({
                            role: 'function',
                            parts: [{
                                functionResponse: {
                                    name: h.name,
                                    response: { result: h.content }
                                }
                            }]
                        });
                    }
                }
            }

            if (prompt) {
                mappedHistory.push({ role: 'user', parts: [{ text: prompt }] });
            }

            // gemini-2.5-* thinking: budget=0 causes consistent empty STOP responses in
            // multi-turn conversations with tool call history. A small non-zero budget lets
            // the model reason about tool calls without going overboard on tokens.
            const isThinkingModel = finalModel.includes("2.5");
            const generationConfig: Record<string, any> = {
                temperature: temperature ?? 0.7,
                maxOutputTokens: maxTokens,
            };
            if (isThinkingModel) {
                generationConfig.thinkingConfig = { thinkingBudget: 512 };
            }

            const result = await genModel.generateContent({
                contents: mappedHistory,
                generationConfig,
            });

            const response = await result.response;

            let content = null;
            let textError: unknown = null;
            try { content = response.text() || null; } catch (e) { textError = e; }

            const functionCalls = response.functionCalls();
            const tool_calls = functionCalls && functionCalls.length > 0 ? functionCalls.map(fc => ({
                id: `call_${Math.random().toString(36).substring(7)}`,
                type: "function",
                function: {
                    name: fc.name,
                    arguments: JSON.stringify(fc.args)
                }
            })) : undefined;

            if (!content && !tool_calls) {
                const blockReason = (response as any)?.promptFeedback?.blockReason;
                const candidate = (response as any)?.candidates?.[0];
                const finishReason = candidate?.finishReason;
                const safetyRatings = candidate?.safetyRatings;
                logger.error("[GoogleProvider] Empty response details", {
                    blockReason,
                    finishReason,
                    safetyRatings,
                    textError: textError instanceof Error ? textError.message : String(textError),
                    model: finalModel,
                });
                throw new Error(blockReason
                    ? `Gemini blocked the response (${blockReason})`
                    : finishReason && finishReason !== "STOP"
                        ? `Gemini returned empty response (finishReason=${finishReason})`
                        : "Gemini returned an empty response (no text and no function calls)"
                );
            }

            return {
                content,
                tool_calls: tool_calls as any,
                originalResponse: response,
                usage: response.usageMetadata ? {
                    totalTokens: response.usageMetadata.totalTokenCount,
                    promptTokens: response.usageMetadata.promptTokenCount,
                    completionTokens: response.usageMetadata.candidatesTokenCount,
                } : undefined
            };

        } catch (error) {
            logger.error("[GoogleProvider] Generation failed", {
                error: error instanceof Error ? { message: error.message, name: error.name } : error
            });
            throw error;
        }
    }
}
