import { LLMProvider } from "./types";
import { OpenAIProvider } from "./providers/OpenAIProvider";
import { AnthropicProvider } from "./providers/AnthropicProvider";
import { GoogleProvider } from "./providers/GoogleProvider";

export class LLMService {
    private providers = new Map<string, LLMProvider>();
    private defaultProviderName = "openai";

    constructor() {
        this.registerProvider(new OpenAIProvider());
        this.registerProvider(new AnthropicProvider());
        this.registerProvider(new GoogleProvider());
    }

    registerProvider(provider: LLMProvider) {
        this.providers.set(provider.name, provider);
    }

    getProvider(name?: string): LLMProvider {
        const target = name || this.defaultProviderName;
        const provider = this.providers.get(target);
        if (!provider) {
            throw new Error(`LLM Provider '${target}' not found.`);
        }
        return provider;
    }

    configure(providerName: string, config: Record<string, any>) {
        const provider = this.getProvider(providerName);
        provider.configure(config);
    }

    static createFromConfig(providerName: string, config: { apiKey: string, model?: string }): LLMProvider {
        switch (providerName) {
            case 'openai':
                return new OpenAIProvider(config.apiKey, config.model);
            case 'anthropic':
                return new AnthropicProvider(config.apiKey, config.model);
            case 'google':
                return new GoogleProvider(config.apiKey, config.model);
            default:
                throw new Error(`Unsupported LLM provider: ${providerName}`);
        }
    }
}

export const llmService = new LLMService();
