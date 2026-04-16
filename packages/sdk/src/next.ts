import type { EvoluteseClient, ExecutePayload } from "./client.js";

function extractPayload(body: any): ExecutePayload {
  return {
    tenant_id: body.tenant_id,
    text: body.text,
    intent: body.intent,
    action: body.action,
    values: body.values,
    parentExecutionId: body.parentExecutionId,
    threadId: body.threadId,
  };
}

/** Next.js App Router SSE route handler — streams trace events then sends COMPLETE. */
export function createNextRoute(client: EvoluteseClient) {
  return async function POST(req: Request) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const body = await req.json();
          const result = await client.stream(extractPayload(body), (event) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
          });
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "COMPLETE", data: result })}\n\n`));
          controller.close();
        } catch (err: any) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "ERROR", error: err.message ?? "internal_error" })}\n\n`));
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });
  };
}

/** Next.js App Router REST route handler — returns the final result as JSON. */
export function createNextRestRoute(client: EvoluteseClient) {
  return async function POST(req: Request) {
    try {
      const body = await req.json();
      const result = await client.execute(extractPayload(body));
      return Response.json(result);
    } catch (err: any) {
      return Response.json({ error: err.message ?? "internal_error" }, { status: 500 });
    }
  };
}
