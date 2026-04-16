import type { Request, Response } from "express";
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

/** SSE handler — streams trace events then sends COMPLETE. */
export function createExpressHandler(client: EvoluteseClient) {
  return async (req: Request, res: Response) => {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    try {
      const result = await client.stream(extractPayload(req.body), (event) => {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      });
      res.write(`data: ${JSON.stringify({ type: "COMPLETE", data: result })}\n\n`);
      res.end();
    } catch (err: any) {
      res.write(`data: ${JSON.stringify({ type: "ERROR", error: err.message ?? "internal_error" })}\n\n`);
      res.end();
    }
  };
}

/** REST handler — returns the final result as JSON, no streaming. */
export function createExpressRestHandler(client: EvoluteseClient) {
  return async (req: Request, res: Response) => {
    try {
      const result = await client.execute(extractPayload(req.body));
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message ?? "internal_error" });
    }
  };
}
