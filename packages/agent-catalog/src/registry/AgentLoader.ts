import path from "path";
import { promises as fs } from "fs";
import { logger, AgentDefinition } from "@evolutese/runtime";
import { loadYamlFile as yamlLoader } from "../utils/yamlLoader";
import { AgentLoadingError } from "../errors";
import AgentValidator from "./AgentValidator";

export interface LoadedAgentDefinition {
  definition: AgentDefinition;
  relativePath: string;
}

export class AgentLoader {
  private validator: AgentValidator;

  constructor(validator: AgentValidator = new AgentValidator()) {
    this.validator = validator;
  }

  private async scanDirectory(agentsDir: string, base = agentsDir): Promise<string[]> {
    const entries = await fs.readdir(agentsDir, { withFileTypes: true });
    const results: string[] = [];
    for (const entry of entries) {
      const full = path.join(agentsDir, entry.name);
      if (entry.isDirectory()) {
        results.push(...await this.scanDirectory(full, base));
      } else if (entry.name.endsWith(".yml") || entry.name.endsWith(".yaml")) {
        results.push(path.relative(base, full));
      }
    }
    return results;
  }

  private async resolveEntries(agentsDir: string, registryFile: string): Promise<string[]> {
    const registryPath = path.join(agentsDir, registryFile);
    try {
      const raw = await fs.readFile(registryPath, "utf-8");
      return JSON.parse(raw);
    } catch (error) {
      logger.warn(
        `[AgentLoader] Unable to read registry file at ${registryPath}. Falling back to directory scan.`,
        error instanceof Error ? { message: error.message } : undefined
      );
      return this.scanDirectory(agentsDir);
    }
  }

  async loadAgents(agentsDir: string, registryFile: string): Promise<LoadedAgentDefinition[]> {
    const entries = await this.resolveEntries(agentsDir, registryFile);
    const results: LoadedAgentDefinition[] = [];

    for (const relativePath of entries) {
      const filePath = path.join(agentsDir, relativePath);
      try {
        const definition = await yamlLoader(filePath);
        const validated = this.validator.validate(definition, filePath);
        results.push({ definition: validated, relativePath });
      } catch (error) {
        const cause = error instanceof Error ? error : new Error(String(error));
        logger.warn(`[AgentLoader] Failed to load agent from ${filePath}: ${cause.message}`);
        throw new AgentLoadingError(filePath, cause);
      }
    }

    return results;
  }
}

export default AgentLoader;
