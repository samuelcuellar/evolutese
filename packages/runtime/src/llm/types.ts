export interface LLMRequest {
    prompt?: string;
    systemPrompt?: string;
    outputSchema?: Record<string, any>;
    temperature?: number;
    maxTokens?: number;
    model?: string;
    history?: any[];
    tools?: any[];
}

export interface LLMResponse {
    content: string | null;
    data?: any; // Parsed JSON if schema provided
    tool_calls?: any[];
    originalResponse?: any;
    usage?: {
        totalTokens: number;
        promptTokens: number;
        completionTokens: number;
    };
}

export interface LLMProvider {
    name: string;
    configure(config: Record<string, any>): void;
    generate(request: LLMRequest): Promise<LLMResponse>;
}
