import { LLMProvider } from "./types";
import { OpenAIProvider } from "./providers/OpenAIProvider";
import { AnthropicProvider } from "./providers/AnthropicProvider";
import { GoogleProvider } from "./providers/GoogleProvider";
import { OllamaProvider } from "./providers/OllamaProvider";
import { OpenRouterProvider } from "./providers/OpenRouterProvider";

export type ProviderConstructor = new () => LLMProvider;

export class LLMService {
    private providers = new Map<string, LLMProvider>();
    private providerClasses = new Map<string, ProviderConstructor>();
    private defaultProviderName = process.env.LLM_PROVIDER ?? "openai";

    constructor() {
        this.registerProviderClass(OpenAIProvider);
        this.registerProviderClass(AnthropicProvider);
        this.registerProviderClass(GoogleProvider);
        this.registerProviderClass(OllamaProvider);
        this.registerProviderClass(OpenRouterProvider);
    }

    /** 
     * Registers a Provider class. It automatically initializes the default instance 
     * and keeps the class reference for BYOK dynamic instantiations.
     */
    registerProviderClass(ClassRef: ProviderConstructor) {
        const instance = new ClassRef();
        this.providerClasses.set(instance.name, ClassRef);
        this.providers.set(instance.name, instance);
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

    createFromConfig(providerName: string, config: { apiKey?: string, model?: string, baseURL?: string }): LLMProvider {
        const ClassRef = this.providerClasses.get(providerName);
        if (ClassRef) {
            const instance = new ClassRef();
            instance.configure(config);
            return instance;
        }
        throw new Error(`Unsupported LLM provider: ${providerName}`);
    }

    static createFromConfig(providerName: string, config: { apiKey?: string, model?: string, baseURL?: string }): LLMProvider {
        return llmService.createFromConfig(providerName, config);
    }
}

export const llmService = new LLMService();
