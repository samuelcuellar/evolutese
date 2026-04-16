export class AgentNotFoundError extends Error {
  constructor(agentId: string) {
    super(`Agent '${agentId}' not found`);
    this.name = "AgentNotFoundError";
  }
}
