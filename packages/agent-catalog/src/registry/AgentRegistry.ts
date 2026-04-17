import path from "path";
import { existsSync } from "fs";
import { logger, jsonSchemaToDescribe, AgentDefinition, AgentIntentDefinition, IntentPreferredView } from "@evolutese/runtime";
import { locateAgentCatalog } from "../locate";
import type { AgentDescribeResult } from "../types";
import { AgentNotFoundError } from "../errors";
import AgentLoader from "./AgentLoader";
import BaseAgent from "./BaseAgent";
import { AgentStorage } from "../storage/AgentStorage";
import { FileSystemAgentStorage } from "../storage/FileSystemAgentStorage";

export interface AgentSummary {
  id: string;
  name: string;
}

export interface AgentDetailsResponse {
  id: string;
  definition: any;
  intents: Record<string, any>;
  actions: Record<string, any>;
  prompts: Record<string, string>;
}

export interface AgentConfig {
  id: string;
  name: string;
  description: string;
  intents: any[];
  actions: any[];
}

export interface LoadedAgentIntentConfig {
  name: string;
  description?: string;
  schema?: AgentDescribeResult | null;
  prompt?: string;
  preferredView?: IntentPreferredView;
  outputSchema?: AgentIntentDefinition["output_schema"];
  next_action?: string;
}

export interface LoadedAgentConfig {
  name: string;
  description?: string;
  preferredView?: IntentPreferredView;
  intents: Map<string, LoadedAgentIntentConfig>;
}

export interface AgentRegistryOptions {
  agentsDir?: string;
  registryFile?: string;
}

interface MatchResult {
  agentId: string;
  action: string;
  confidence: number;
  params?: Record<string, any>;
}

export class AgentRegistry {
  private agents = new Map<string, BaseAgent>();
  private definitions = new Map<string, AgentDefinition>();
  private configs = new Map<string, LoadedAgentConfig>();
  private filePaths = new Map<string, string>();
  private _agentsDir: string | undefined;
  private registryFile = "registry.json";
  private loader: AgentLoader;

  private _storage: AgentStorage | undefined;

  private get agentsDir(): string {
    if (!this._agentsDir) {
      this._agentsDir = locateAgentCatalog();
    }
    return this._agentsDir;
  }

  private get storage(): AgentStorage {
    if (!this._storage) {
      this._storage = new FileSystemAgentStorage(this.agentsDir, this.registryFile);
    }
    return this._storage;
  }

  private set storage(value: AgentStorage) {
    this._storage = value;
  }

  constructor(loader: AgentLoader = new AgentLoader()) {
    this.loader = loader;
  }

  setStorage(storage: AgentStorage) {
    this.storage = storage;
  }

  // Resolve the package root (handles both src and dist builds) and default agents directory
  private static resolveDefaultAgentsDir(): string {
    return locateAgentCatalog();
  }


  configure(options: AgentRegistryOptions): void {
    if (options.agentsDir) {
      this._agentsDir = path.isAbsolute(options.agentsDir)
        ? options.agentsDir
        : path.resolve(options.agentsDir);
    }
    if (options.registryFile) {
      this.registryFile = options.registryFile;
    }

    // If configured path does not exist, fallback to the default package root
    if (!existsSync(this.agentsDir)) {
      const defaultDir = AgentRegistry.resolveDefaultAgentsDir();
      logger.warn(`[AgentRegistry] Provided agentsDir does not exist. Falling back to ${defaultDir}`);
      this._agentsDir = defaultDir;
    }

    // Re-initialize default storage with new config if not overridden
    if (this._storage instanceof FileSystemAgentStorage) {
      this._storage = new FileSystemAgentStorage(this.agentsDir, this.registryFile);
    }
  }

  async loadFromRegistry(tenantId?: string): Promise<void> {
    logger.info(`[AgentRegistry] Initializing agent registry (tenant: ${tenantId || 'global'})`);

    // Use configured paths or defaults
    const finalAgentsDir = this.agentsDir;


    if (!existsSync(finalAgentsDir)) {
      logger.warn(`[AgentRegistry] Agents directory not found at ${finalAgentsDir}`);
      return;
    }

    try {
      // Pass tenantId to storage. If global (system agents), these are always loaded + tenant specific ones.
      // But registry in-memory cache needs to distinguish or we need per-request lookup?
      // AgentRegistry typically holds ALL available agents.
      // If we are multi-tenant, `this.agents` map is tricky.
      // Option A: Load ALL agents for ALL tenants into memory (might be huge).
      // Option B: `loadFromRegistry` is only called at startup for GLOBAL agents. Per-request logic queries storage directly?
      // Given the current architecture, AgentRegistry seems to be a singleton in-memory cache.
      // Ideally, we move to per-request storage queries and caching (Redis/LRU).
      // For now, let's keep it simple:
      // - loadFromRegistry() loads GLOBAL agents (system defaults).
      // - To get tenant agents, we need a new method `getTenantAgents(tenantId)` that queries storage directly and bypasses or supplements the cache.

      const definitions = await this.storage.loadAll(tenantId);

      this.agents.clear();
      this.definitions.clear();
      this.configs.clear();

      for (const definition of definitions) {
        try {
          // Validation should happen in Storage or here? 
          // Assuming storage returns valid definitions.
          const agent = new BaseAgent(definition);
          this.registerAgent(agent, definition);
          logger.info(`[AgentRegistry] Loaded agent '${definition.name}' (id: ${definition.id})`);
        } catch (error) {
          logger.warn(`[AgentRegistry] Failed to register agent ${definition.name}`, { error });
        }
      }

      logger.info(`[AgentRegistry] Successfully initialized with ${this.agents.size} agents`);
    } catch (error) {
      logger.error('[AgentRegistry] Failed to initialize agents', { error });
      throw error;
    }
  }

  getAgent(id: string): BaseAgent | undefined {
    return this.agents.get(id);
  }

  listAgents(): BaseAgent[] {
    return Array.from(this.agents.values());
  }

  listAgentIds(): string[] {
    return Array.from(this.agents.keys());
  }

  listSummaries(): AgentSummary[] {
    return Array.from(this.definitions.entries()).map(([id, definition]) => ({
      id,
      name: definition?.name ?? id,
    }));
  }

  // Static convenience wrapper if needed by API patterns
  static listSummaries(): AgentSummary[] {
    // Accessing singleton through default export pattern if this was a class ref
    // usage in agents.routes.ts implies AgentRegistry.listSummaries()
    // but agents.routes.ts imports { AgentRegistry } from ...
    // Looking at index.ts, AgentRegistry is exported as the *instance* ?
    // "export { default as AgentRegistry } from './registry/AgentRegistry';"
    // No, usually it matches the class.
    return registry.listSummaries();
  }

  getDetails(agentId: string): AgentDetailsResponse {
    const definition = this.definitions.get(agentId);
    if (!definition) {
      throw new AgentNotFoundError(agentId);
    }

    const intents: Record<string, any> = {};
    for (const intent of definition.intents ?? []) {
      if (!intent?.name) continue;
      intents[intent.name] = { ...intent };
    }

    const actions: Record<string, any> = {};
    for (const action of definition.actions ?? []) {
      if (!action?.id) continue;
      const { id, connector: _connector, ...rest } = action;
      void _connector;
      // Strip connector metadata to keep runtime concerns out of catalog responses
      actions[id] = { id, ...rest };
    }

    const prompts: Record<string, string> = {};
    for (const intent of definition.intents ?? []) {
      if (intent?.name && typeof intent.prompt === "string") {
        prompts[intent.name] = intent.prompt;
      }
    }

    return {
      id: agentId,
      definition,
      intents,
      actions,
      prompts,
    };
  }

  static getDetails(id: string): AgentDetailsResponse {
    return registry.getDetails(id);
  }

  async getDetailsAsync(agentId: string, tenantId?: string): Promise<AgentDetailsResponse> {
    // 1. Try memory first (Global agents)
    const definition = this.definitions.get(agentId);
    if (definition) {
      return this.getDetails(agentId);
    }

    // 2. Try Storage (Tenant agents)
    const loadedDef = await this.storage.load(agentId, tenantId);
    if (loadedDef) {
      // We found it in storage (tenant specific or just not loaded global)
      // We can construct the details response "on the fly"
      // Note: reusing private helper would be nice, but duplicating logic for now to avoid refactoring 'getDetails' logic too much
      const def = loadedDef;
      const intents: Record<string, any> = {};
      for (const intent of def.intents ?? []) {
        if (!intent?.name) continue;
        intents[intent.name] = { ...intent };
      }

      const actions: Record<string, any> = {};
      for (const action of def.actions ?? []) {
        if (!action?.id) continue;
        const { id, connector: _connector, ...rest } = action;
        void _connector;
        actions[id] = { id, ...rest };
      }

      const prompts: Record<string, string> = {};
      for (const intent of def.intents ?? []) {
        if (intent?.name && typeof intent.prompt === "string") {
          prompts[intent.name] = intent.prompt;
        }
      }

      return {
        id: agentId,
        definition: def,
        intents,
        actions,
        prompts,
      };
    }

    throw new AgentNotFoundError(agentId);
  }

  static async getDetailsAsync(id: string, tenantId?: string): Promise<AgentDetailsResponse> {
    return registry.getDetailsAsync(id, tenantId);
  }

  getConfig(agentId: string): AgentConfig {
    const definition = this.definitions.get(agentId);
    if (!definition) {
      throw new AgentNotFoundError(agentId);
    }

    return {
      id: agentId,
      name: definition.name,
      description: definition.description ?? "",
      intents: (definition.intents ?? []).map((intent) => ({
        name: intent.name,
        description: intent.description,
        input_schema: intent.input_schema,
        output_schema: intent.output_schema,
        preferred_view: intent.preferred_view,
        type: intent.type,
      })),
      actions: definition.actions.map((action) => ({
        id: action.id,
      })),
    };
  }

  static getConfig(id: string): AgentConfig {
    return registry.getConfig(id);
  }

  async getConfigAsync(agentId: string, tenantId?: string): Promise<AgentConfig> {
    // 1. Memory
    if (this.definitions.has(agentId)) {
      return this.getConfig(agentId);
    }

    // 2. Storage
    const def = await this.storage.load(agentId, tenantId);
    if (def) {
      return {
        id: agentId,
        name: def.name,
        description: def.description ?? "",
        intents: (def.intents ?? []).map((intent) => ({
          name: intent.name,
          description: intent.description,
          input_schema: intent.input_schema,
          output_schema: intent.output_schema,
          preferred_view: intent.preferred_view,
          type: intent.type,
        })),
        actions: def.actions.map((action) => ({
          id: action.id,
        })),
      };
    }

    throw new AgentNotFoundError(agentId);
  }

  static async getConfigAsync(id: string, tenantId?: string): Promise<AgentConfig> {
    return registry.getConfigAsync(id, tenantId);
  }

  getAgentConfig(agentId: string | undefined): LoadedAgentConfig | null {
    if (!agentId) return null;
    return this.configs.get(agentId) ?? null;
  }




  async match(text: string, _context?: any): Promise<MatchResult | null> {
    logger.debug(`[AgentRegistry] Matching text against ${this.agents.size} agents`);

    const normalised = text.toLowerCase();
    const tokens = new Set(
      normalised
        .split(/[^a-z0-9]+/i)
        .map((token) => token.trim())
        .filter(Boolean)
    );

    const tokenMatches = (value: string): number => {
      const parts = value
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(Boolean);
      let score = 0;
      for (const part of parts) {
        if (tokens.has(part) || tokens.has(`${part}s`)) {
          score += 1;
        }
      }
      return score;
    };

    for (const agent of this.agents.values()) {
      // Allow global matching for demo purposes without agent ID

      const intents = agent.listIntents();
      if (intents.length > 0) {
        let bestIntent = intents[0];
        let bestScore = tokenMatches(bestIntent.name);
        for (const intent of intents.slice(1)) {
          const score = tokenMatches(intent.name);
          if (score > bestScore) {
            bestScore = score;
            bestIntent = intent;
          }
        }
        if (bestScore > 0) {
          logger.debug(`[AgentRegistry] Found match for agent '${agent.id}' with intent '${bestIntent.name}' (score: ${bestScore})`);
          return {
            agentId: agent.id,
            action: `${agent.id}.${bestIntent.name}`,
            confidence: 0.4,
          };
        }
        logger.debug(`[AgentRegistry] Found weak match for agent '${agent.id}' with intent '${bestIntent.name}'`);
        return {
          agentId: agent.id,
          action: `${agent.id}.${bestIntent.name}`,
          confidence: 0.3,
        };
      }

      const firstAction = agent.listActions()[0];
      if (firstAction) {
        logger.debug(`[AgentRegistry] Found fallback match for agent '${agent.id}' with action '${firstAction.id}'`);
        return {
          agentId: agent.id,
          action: `${agent.id}.${firstAction.id}`,
          confidence: 0.3,
        };
      }
    }

    logger.debug(`[AgentRegistry] No match found for text: ${text}`);
    return null;
  }

  // Agent lifecycle management
  unregisterAgent(agentId: string): boolean {
    const removed = this.agents.delete(agentId) &&
      this.definitions.delete(agentId) &&
      this.configs.delete(agentId) &&
      this.filePaths.delete(agentId);

    if (removed) {
      logger.info(`[AgentRegistry] Unregistered agent '${agentId}'`);
    }

    return removed;
  }

  async reload(): Promise<void> {
    logger.info('[AgentRegistry] Reloading all agents');
    await this.loadFromRegistry();
  }

  // Health check for all agents
  async healthCheck(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};

    for (const [agentId, agent] of this.agents) {
      try {
        // Basic health check - ensure agent can list its actions/intents
        const actions = agent.listActions();
        const intents = agent.listIntents();
        results[agentId] = actions.length > 0 || intents.length > 0;
      } catch (error) {
        logger.warn(`[AgentRegistry] Health check failed for agent '${agentId}'`, { error });
        results[agentId] = false;
      }
    }

    return results;
  }

  // Statistics and monitoring
  getStats(): Record<string, any> {
    return {
      totalAgents: this.agents.size,
      agentIds: this.listAgentIds(),
      agentConfigs: Array.from(this.configs.keys()),
    };
  }

  hasAgent(id: string): boolean {
    return this.agents.has(id);
  }

  static hasAgent(id: string): boolean {
    return registry.hasAgent(id);
  }

  async hasAgentAsync(id: string, tenantId?: string): Promise<boolean> {
    if (this.agents.has(id)) return true;
    const def = await this.storage.load(id, tenantId);
    return !!def;
  }

  static async hasAgentAsync(id: string, tenantId?: string): Promise<boolean> {
    return registry.hasAgentAsync(id, tenantId);
  }

  getAgentDefinition(agentId: string): AgentDefinition | null {
    return this.definitions.get(agentId) || null;
  }

  registerAgent(agent: BaseAgent, definition: AgentDefinition) {
    this.agents.set(agent.id, agent);
    this.definitions.set(agent.id, definition);
    this.configs.set(agent.id, this.createAgentConfig(definition));
  }

  static registerAgent(definition: AgentDefinition): void {
    const agent = new BaseAgent(definition);
    registry.registerAgent(agent, definition);
  }

  async listTenantAgents(tenantId: string): Promise<AgentSummary[]> {
    // Determine if we should query storage directly or use cache.
    // If storage is DB, query directly.
    if (this.storage instanceof FileSystemAgentStorage) {
      // FS storage is global only. Return what we have in cache.
      return this.listSummaries();
    }

    // DB Storage: Query for this tenant + global
    const definitions = await this.storage.loadAll(tenantId);
    return definitions.map(def => ({
      id: def.id,
      name: def.name
    }));
  }

  static async listTenantAgents(tenantId: string): Promise<AgentSummary[]> {
    return registry.listTenantAgents(tenantId);
  }

  async listTenantAgentIds(tenantId: string): Promise<string[]> {
    if (this.storage instanceof FileSystemAgentStorage) {
      return this.listAgentIds();
    }
    const definitions = await this.storage.loadAll(tenantId);
    return definitions.map(def => def.id);
  }

  static async listTenantAgentIds(tenantId: string): Promise<string[]> {
    return registry.listTenantAgentIds(tenantId);
  }

  async saveAgent(id: string, definition: any, tenantId?: string): Promise<void> {
    // Definition might come as string (yaml) or object
    let agentDef: AgentDefinition;
    if (typeof definition === 'string') {
      const yaml = await import("yaml");
      agentDef = yaml.parse(definition) as AgentDefinition;
    } else {
      agentDef = definition as AgentDefinition;
    }

    if (!agentDef.id) agentDef.id = id;

    await this.storage.save(id, agentDef, tenantId);

    // If global (no tenantId), reload the global cache
    if (!tenantId) {
      await this.reload();
    }
    // If tenant specific, we don't update global cache.
  }

  static async saveAgent(id: string, definition: any, tenantId?: string): Promise<void> {
    return registry.saveAgent(id, definition, tenantId);
  }

  private createAgentConfig(definition: AgentDefinition): LoadedAgentConfig {
    const intents = new Map<string, LoadedAgentIntentConfig>();
    for (const action of definition.actions) {
      intents.set(action.id, {
        name: action.id,
        description: definition.description,
        schema: null,
        prompt: definition.description,
      });
    }

    for (const intent of definition.intents ?? []) {
      const schema = this.buildIntentSchema(definition, intent);
      intents.set(intent.name, {
        name: intent.name,
        description: intent.description,
        schema,
        prompt: intent.description ?? definition.description,
        preferredView: intent.preferred_view as IntentPreferredView,
        outputSchema: intent.output_schema,
        next_action: (intent as any).next_action,
      });
    }
    return {
      name: definition.name,
      description: definition.description,
      preferredView: "form",
      intents,
    };
  }

  private buildIntentSchema(
    definition: AgentDefinition,
    intent: AgentIntentDefinition
  ): AgentDescribeResult | null {
    const action = `${definition.name}.${intent.name}`;
    const result = jsonSchemaToDescribe(action, intent.input_schema, intent.description ?? definition.description, "agent");
    if (result) return result;
    // Fallback minimal schema when no input schema provided or invalid
    return {
      action,
      prompt: intent.description ?? definition.description,
      required: [],
      optional: [],
      parameters: {},
      source: "agent",
    };
  }

}

const registry = new AgentRegistry();
export default registry;
