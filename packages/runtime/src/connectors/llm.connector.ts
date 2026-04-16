import { logger, type Connector, type ConnectorExecutionContext } from "../shared/index";
import { llmService, LLMRequest, LLMService } from "../llm/index";

export interface LLMConnectorParams {
  prompt: string;
  description?: string;
  input?: Record<string, any>;
  outputSchema?: Record<string, any>;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}



function buildSystemPrompt(description?: string, outputSchema?: Record<string, any>): string {
  const parts: string[] = [
    "You are an assistant that fulfils declarative agent intents.",
  ];
  if (description) {
    parts.push(description);
  }
  if (outputSchema) {
    parts.push(
      "Return a JSON object that strictly matches the following JSON schema:",
      JSON.stringify(outputSchema)
    );
  } else {
    parts.push("Always respond with a valid JSON object.");
  }
  return parts.join("\n\n");
}

export class LLMConnector implements Connector<LLMConnectorParams> {

  constructor(apiKey: string | undefined = process.env.OPENAI_API_KEY) {
    // Configure global service if key is present. 
    // Note: In a real multi-tenant scenario, we might want instance-scoped configuration.
    if (apiKey) {
      llmService.configure('openai', { apiKey });
    }
  }

  async execute(params: LLMConnectorParams & { objective?: string, guidance?: string }, context?: ConnectorExecutionContext): Promise<any> {
    let { prompt } = params;
    // destructure let-schema so we can modify it
    const { outputSchema } = params;
    const { description, temperature, maxTokens, model, input, objective, guidance } = params;

    // Auto-inject UI schema if preferredView is document
    // DEPRECATED: We now use ViewDescriptor metadata (x-ui-*) for document rendering
    /*
    if (context && (context as any).metadata?.preferredView === 'document') {
      if (!outputSchema) {
        outputSchema = { type: 'object', properties: {} };
      }
      // Ensure properties exists
      if (!outputSchema.properties) {
        outputSchema.properties = {};
      }

      // Inject ui if missing
      if (!outputSchema.properties.ui) {
        outputSchema.properties.ui = {
          description: 'Structured view definition for the document renderer',
          ...STANDARD_UI_SCHEMA
        };
      }

      // Inject prompt instructions
      if (prompt && !prompt.includes("generate a \"ui\" object")) {
        prompt = prompt + "\n" + STANDARD_UI_PROMPT;
      }
    }
    */

    // Auto-construct prompt from objective/guidance if missing
    if (!prompt) {
      const parts = [];
      if (objective) parts.push(`Objective: ${objective}`);
      if (guidance) parts.push(`Guidance: ${guidance}`);

      // Fix for empty input being dropped or causing null
      // We explicitly check for input in params OR in context
      const effectiveInput = input || (context?.input);
      if (effectiveInput) {
        parts.push(`Input payload: ${JSON.stringify(effectiveInput, null, 2)}`);
      } else {
        parts.push("Input payload: {}");
      }

      prompt = parts.join("\n\n");
    }

    // 1. Build Request
    const systemPrompt = buildSystemPrompt(description, outputSchema);
    const request: LLMRequest = {
      prompt,
      systemPrompt,
      outputSchema,
      temperature,
      maxTokens,
      model
    };

    logger.info("[LLMConnector] Executing LLM intent via Service", {
      model,
      hasSchema: Boolean(outputSchema),
      context,
    });

    try {
      // 2. Delegate to Service
      let provider: any;
      const llmConfig = context?.metadata?.llmConfig;

      if (llmConfig && llmConfig.apiKey && llmConfig.providerId) {
        logger.debug("[LLMConnector] Using BYOK configuration", {
          provider: llmConfig.providerId,
          model: llmConfig.modelId || model
        });
        provider = LLMService.createFromConfig(llmConfig.providerId, {
          apiKey: llmConfig.apiKey,
          model: llmConfig.modelId || model
        });
      } else {
        provider = llmService.getProvider(); // Gets default (openai)
      }

      const response = await provider.generate(request);

      // 3. Return parsed data or content
      if (response.data) {
        return response.data;
      }

      // Fallback: try parsing content if data wasn't auto-parsed
      const content = response.content;
      try {
        // Robust JSON parsing: strip markdown code blocks
        let clean = content.trim();
        if (clean.startsWith("```")) {
          clean = clean.replace(/^```(?:\w+)?\s*/, "").replace(/\s*```$/, "");
        }

        // Find first '{' and last '}' to handle potential preamble text
        const start = clean.indexOf("{");
        const end = clean.lastIndexOf("}");
        if (start !== -1 && end !== -1 && end > start) {
          clean = clean.substring(start, end + 1);
        }

        return JSON.parse(clean);
      } catch (e) {
        // If schema was requested but JSON failed, we throw
        if (outputSchema) {
          logger.warn("[LLMConnector] Failed to parse model response as JSON", {
            intent: context?.intent,
            raw: content,
            error: String(e),
          });
          throw new Error("LLM connector returned a non-JSON response");
        }
        // Otherwise return raw string
        return { content };
      }

    } catch (error) {
      logger.error("[LLMConnector] Execution failed", { error });
      throw error;
    }
  }
}

const llmConnector = new LLMConnector();
export default llmConnector;
