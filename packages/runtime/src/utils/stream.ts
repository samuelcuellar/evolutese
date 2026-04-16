export interface StreamExecutionOptions {
    endpoint: string;
    body: Record<string, any>;
    headers?: Record<string, string>;
    onEvent?: (event: any) => void;
}

export async function consumeEvoluteseStream<TResponse = any>({
    endpoint,
    body,
    headers = {},
    onEvent
}: StreamExecutionOptions): Promise<TResponse> {
    const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
    });

    if (!res.ok) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let errorBody: Record<string, any> = {};
        try {
            errorBody = await res.json() as Record<string, any>;
        } catch {
            // Response body is not JSON — ignore
        }
        throw new Error(errorBody['error'] || `Stream execution failed: ${res.statusText}`);
    }

    if (!res.body) throw new Error("ReadableStream not supported by the environment");

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    for (let reading = true; reading;) {
        const { done, value } = await reader.read();
        if (done) { reading = false; break; }

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || ""; // keep partial chunk in buffer

        for (const line of lines) {
            if (!line.startsWith("data: ")) continue;
            try {
                const eventStr = line.slice(6);
                const event = JSON.parse(eventStr);

                if (onEvent) onEvent(event);

                if (event.type === 'COMPLETE') {
                    return event.data;
                } else if (event.type === 'ERROR') {
                    throw new Error(event.error || event.message || "Execution stream returned an error.");
                }
            } catch (e) {
                if (e instanceof SyntaxError) {
                    // Ignore JSON parse errors from partial/malformed chunks
                } else {
                    throw e;
                }
            }
        }
    }
    throw new Error("Stream ended without COMPLETE event");
}
