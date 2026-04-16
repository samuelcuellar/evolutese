export class AgentLoadingError extends Error {
  constructor(path: string, inner: Error) {
    super(`Failed to load agent from '${path}': ${inner.message}`);
    this.name = "AgentLoadingError";
  }
}
