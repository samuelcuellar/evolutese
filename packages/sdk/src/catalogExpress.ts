import { Request, Response } from "express";
import { AgentRegistry } from "@evolutese/agent-catalog";

export function createCatalogExpressHandler() {
  return async (req: Request, res: Response) => {
    try {
      const agents = await AgentRegistry.listTenantAgents("");

      const payload = [];
      for (const agent of agents) {
        const details = await AgentRegistry.getDetailsAsync(agent.id, "");
        payload.push({
          id: agent.id,
          name: agent.name,
          intents: Object.values(details.intents || {}).map((intent: any) => ({
            ...intent,
            example_commands: intent.example_commands ?? [],
          })),
        });
      }

      res.json({ agents: payload });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };
}
