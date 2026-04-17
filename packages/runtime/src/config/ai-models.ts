export interface AIProvider {
    id: string;
    name: string;
}

export interface AIModel {
    id: string;
    providerId: string;
    name: string;
    contextWindow: number;
    recommendedTask: string;
}

export const SUPPORTED_PROVIDERS: AIProvider[] = [
    { id: 'openai', name: 'OpenAI' },
    { id: 'anthropic', name: 'Anthropic' },
    { id: 'google', name: 'Google (Gemini)' },
    { id: 'xai', name: 'xAI (Grok)' },
    { id: 'deepseek', name: 'DeepSeek' },
    { id: 'mistral', name: 'Mistral' },
    { id: 'ollama', name: 'Ollama (local)' },
    { id: 'openrouter', name: 'OpenRouter' },
];

export const RECOMMENDED_MODELS: AIModel[] = [
    // OpenAI
    { id: 'gpt-5', providerId: 'openai', name: 'GPT-5', contextWindow: 1000000, recommendedTask: 'Most capable — autonomous agents' },
    { id: 'gpt-4.1', providerId: 'openai', name: 'GPT-4.1', contextWindow: 1000000, recommendedTask: 'Complex agents — large context' },
    { id: 'gpt-4.1-mini', providerId: 'openai', name: 'GPT-4.1 Mini', contextWindow: 1000000, recommendedTask: 'Fast and cost-efficient' },
    { id: 'gpt-4o', providerId: 'openai', name: 'GPT-4o', contextWindow: 128000, recommendedTask: 'Multimodal agents' },
    { id: 'o4-mini', providerId: 'openai', name: 'o4 Mini', contextWindow: 200000, recommendedTask: 'Reasoning — fast' },
    { id: 'o3', providerId: 'openai', name: 'o3', contextWindow: 200000, recommendedTask: 'Reasoning — maximum accuracy' },

    // Anthropic
    { id: 'claude-opus-4-6', providerId: 'anthropic', name: 'Claude Opus 4.6', contextWindow: 200000, recommendedTask: 'Most capable — complex workflows' },
    { id: 'claude-sonnet-4-6', providerId: 'anthropic', name: 'Claude Sonnet 4.6', contextWindow: 200000, recommendedTask: 'Best balance of speed and quality' },
    { id: 'claude-haiku-4-5-20251001', providerId: 'anthropic', name: 'Claude Haiku 4.5', contextWindow: 200000, recommendedTask: 'Fast and lightweight' },

    // Google
    { id: 'gemini-3.1-pro', providerId: 'google', name: 'Gemini 3.1 Pro', contextWindow: 4000000, recommendedTask: 'Massive context — multimodal reasoning' },
    { id: 'gemini-2.5-pro', providerId: 'google', name: 'Gemini 2.5 Pro', contextWindow: 2000000, recommendedTask: 'Top performance — large context' },
    { id: 'gemini-2.5-flash', providerId: 'google', name: 'Gemini 2.5 Flash', contextWindow: 1000000, recommendedTask: 'Best balance for Gemini' },
    { id: 'gemini-2.0-flash', providerId: 'google', name: 'Gemini 2.0 Flash', contextWindow: 1000000, recommendedTask: 'Low latency' },

    // xAI (Grok)
    { id: 'grok-4', providerId: 'xai', name: 'Grok 4', contextWindow: 2000000, recommendedTask: 'Most capable — real-time data access' },
    { id: 'grok-4.1-fast', providerId: 'xai', name: 'Grok 4.1 Fast', contextWindow: 2000000, recommendedTask: 'Agentic tool calling — fast' },

    // DeepSeek
    { id: 'deepseek-chat', providerId: 'deepseek', name: 'DeepSeek V3.2', contextWindow: 128000, recommendedTask: 'Best cost/performance — coding & agents' },
    { id: 'deepseek-reasoner', providerId: 'deepseek', name: 'DeepSeek R1', contextWindow: 128000, recommendedTask: 'Reasoning — ultra low cost' },

    // Mistral
    { id: 'mistral-large-latest', providerId: 'mistral', name: 'Mistral Large 3', contextWindow: 128000, recommendedTask: 'EU-friendly — multilingual agents' },
    { id: 'codestral-latest', providerId: 'mistral', name: 'Codestral', contextWindow: 256000, recommendedTask: 'Code generation and completion' },

    // Ollama (Local)
    { id: 'gemma3', providerId: 'ollama', name: 'Gemma 3', contextWindow: 8192, recommendedTask: 'Local open weights — lightweight' },
    { id: 'llama3.2', providerId: 'ollama', name: 'Llama 3.2', contextWindow: 8192, recommendedTask: 'Local fast inference' },

    // OpenRouter
    { id: 'google/gemma-3-27b-it:free', providerId: 'openrouter', name: 'Gemma 3 27B (Free)', contextWindow: 8192, recommendedTask: 'Free tier evaluation' },
    { id: 'meta-llama/llama-3.1-8b-instruct:free', providerId: 'openrouter', name: 'Llama 3.1 8B (Free)', contextWindow: 8192, recommendedTask: 'Free tier evaluation' },
];
