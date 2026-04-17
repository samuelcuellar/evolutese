import OpenAI from "openai";
import { logger } from "../../shared/index";
import { LLMProvider, LLMRequest, LLMResponse } from "../types";

export class OllamaProvider implements LLMProvider {
  public name = "ollama";
  private client: OpenAI;
  private defaultModel = "gemma3";

  constructor(baseURL = "http://localhost:11434/v1", model?: string) {
    this.client = new OpenAI({ apiKey: "ollama", baseURL });
    if (model) this.defaultModel = model;
  }

  configure(config: Record<string, any>): void {
    if (config.baseURL || config.model) {
      this.client = new OpenAI({
        apiKey: "ollama",
        baseURL: config.baseURL ?? "http://localhost:11434/v1",
      });
    }
    if (config.model) this.defaultModel = config.model;
  }

  async generate(request: LLMRequest): Promise<LLMResponse> {
    const { prompt, systemPrompt, temperature, maxTokens, model, history } = request;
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

    // Ollama supports json_schema format on models that declare it; fall back
    // gracefully — the LLMConnector will still attempt JSON parsing via regex.
    if (request.outputSchema) {
      try {
        params.response_format = {
          type: "json_schema",
          json_schema: { name: "response_schema", schema: request.outputSchema },
        };
      } catch {
        // model doesn't support structured output — rely on prompt instructions
      }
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
      if (request.outputSchema && content) {
        try { data = JSON.parse(content); } catch { /* connector handles fallback */ }
      }

      return {
        content,
        data,
        tool_calls: message?.tool_calls as any,
        originalResponse: response,
      };
    } catch (error) {
      logger.error("[OllamaProvider] Generation failed", { error });
      throw error;
    }
  }
}
