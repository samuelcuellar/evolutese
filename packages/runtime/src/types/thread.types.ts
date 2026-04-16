export type Role = "system" | "user" | "assistant" | "tool";

export interface ThreadMessage {
    id: string;
    role: Role;
    content: string | null;
    createdAt: string;

    /**
     * Optional metadata specific to the type of message
     */
    metadata?: Record<string, any>;

    /**
     * For assistant messages that invoke tools
     */
    tool_calls?: ToolCall[];

    /**
     * For tool role messages
     */
    tool_call_id?: string;
    name?: string; // name of the tool called
}

export interface ToolCall {
    id: string;
    type: "function";
    function: {
        name: string;
        arguments: string; // JSON string of arguments
    };
}

export interface Thread {
    id: string;
    tenantId: string;
    userId?: string;
    messages: ThreadMessage[];
    metadata?: Record<string, any>;
    createdAt: string;
    updatedAt: string;
}
