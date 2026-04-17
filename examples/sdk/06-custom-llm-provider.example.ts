import { EvoluteseClient } from "@evolutese/sdk";
import { llmService, LLMProvider, LLMRequest, LLMResponse } from "@evolutese/runtime";

/**
 * 1. Define your Custom LLM Provider
 * This class must implement the `LLMProvider` interface from `@evolutese/runtime`.
 */
class TogetherAIProvider implements LLMProvider {
  // Required: a unique name for this provider
  public name = "togetherai";
  
  private apiKey?: string;
  private defaultModel = "meta-llama/Llama-3-70b-chat-hf";

  // The runtime will call configure() when initializing for a tenant/request
  configure(config: Record<string, any>): void {
    if (config.apiKey) this.apiKey = config.apiKey;
    if (config.model) this.defaultModel = config.model;
  }

  // Generate method is the main interface the Agent Engine interacts with
  async generate(request: LLMRequest): Promise<LLMResponse> {
    const model = request.model || this.defaultModel;
    
    console.log(`[TogetherAIProvider] Evaluating request with model: ${model}...`);
    // Placeholder for actual HTTP fetch call to customized LLM service...
    // const res = await fetch("https://api.together.xyz/v1/chat/completions", ...);

    // Return mock response matching schema expected by EvoluteSe
    return {
      content: "Hello! I am a simulated response from the TogetherAI Provider.",
    };
  }
}

async function main() {
  // 2. Register the Provider BEFORE initializing the Evolutese client
  // Simply pass the Class reference (without instantiating it with `new`)
  llmService.registerProviderClass(TogetherAIProvider);

  // 3. Initialize Evolutese Client and declare your custom provider in the global options
  // (Alternatively: override it in thread-specific execute calls later)
  const client = new EvoluteseClient({
    provider: "togetherai", // Matches the `public name` property above
    model: "meta-llama/Llama-2-13b-chat-hf",
    apiKey: "dummy-together-api-key"
  });

  await client.init();

  console.log("SDK Configured with Custom Provider.");

  // 4. Test an execution over arbitrary Text intent.
  // The SDK will route this intent via the `LLMConnector` which uses "togetherai"
  const result = await client.execute({
    tenant_id: "demo-tenant",
    text: "Say hello and use my new custom provider!"
  });

  console.log("Result from execute:");
  console.log(result);
}

if (require.main === module) {
  main().catch(console.error);
}
