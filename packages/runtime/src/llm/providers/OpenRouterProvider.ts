import OpenAI from "openai";
import { logger } from "../../shared/index";
import { LLMProvider, LLMRequest, LLMResponse } from "../types";

const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

export class OpenRouterProvider implements LLMProvider {
  public name = "openrouter";
  private client: OpenAI | null = null;
  private defaultModel = "google/gemma-3-27b-it:free";

  constructor(apiKey?: string, model?: string) {
    if (apiKey) this.configure({ apiKey, model });
  }

  configure(config: Record<string, any>): void {
    if (config.apiKey) {
      this.client = new OpenAI({
        apiKey: config.apiKey,
        baseURL: OPENROUTER_BASE_URL,
        defaultHeaders: {
          ...(config.referer ? { "HTTP-Referer": config.referer } : {}),
          ...(config.title   ? { "X-Title": config.title }         : {}),
        },
      });
    }
    if (config.model) this.defaultModel = config.model;
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    if (!this.client) {
      throw new Error("OpenRouterProvider is not configured. Missing API key.");
    }

    const { prompt, systemPrompt, outputSchema, temperature, maxTokens, model, history } = request;
    const finalModel = model || this.defaultModel;

    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
    if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
    if (history)      messages.push(...(history as any[]));
    if (prompt)       messages.push({ role: "user", content: prompt });

    const params: OpenAI.Chat.Completions.ChatCompletionCreateParamsNonStreaming = {
      model: finalModel,
      messages,
      temperature: temperature ?? 0.7,
      max_tokens: maxTokens,
    };

    if (outputSchema) {
      params.response_format = {
        type: "json_schema",
        json_schema: { name: "response_schema", schema: outputSchema },
      };
    }

    if (request.tools?.length) {
      params.tools = request.tools as any;
      params.tool_choice = "required";
    }

    try {
      const response = await this.client.chat.completions.create(params);
      const message = response.choices[0]?.message;
      const content = message?.content ?? null;

      let data: any;
      if (outputSchema && content) {
        try { data = JSON.parse(content); } catch { /* connector handles fallback */ }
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
        } : undefined,
      };
    } catch (error) {
      logger.error("[OpenRouterProvider] Generation failed", { error });
      throw error;
    }
  }
}
