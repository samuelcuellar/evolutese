import { AgentDefinition, logger } from "@evolutese/runtime";
import { AgentStorage } from "./AgentStorage";
import AgentLoader from "../registry/AgentLoader";
import path from "path";

export class FileSystemAgentStorage implements AgentStorage {
    private loader: AgentLoader;
    private agentsDir: string;
    private registryFile: string;
    private filePaths = new Map<string, string>();

    constructor(agentsDir: string, registryFile: string = "registry.json") {
        this.agentsDir = agentsDir;
        this.registryFile = registryFile;
        this.loader = new AgentLoader();
    }

    async loadAll(_tenantId?: string): Promise<AgentDefinition[]> {
        // FS storage ignores tenantId (all agents are global/system agents)
        const loadedAgents = await this.loader.loadAgents(this.agentsDir, this.registryFile);
        const definitions: AgentDefinition[] = [];

        for (const { definition, relativePath } of loadedAgents) {
            if (definition.id) { // Ensure ID exists
                // Store path for saving later
                const absolutePath = path.resolve(this.agentsDir, relativePath);
                this.filePaths.set(definition.id, absolutePath);
                definitions.push(definition);
            }
        }
        return definitions;
    }

    async load(id: string, _tenantId?: string): Promise<AgentDefinition | null> {
        // FS storage ignores tenantId
        // FS loading is batch-based usually, but we could scan?
        // For now, let's assume we load all to find one (inefficient but safe for FS)
        // Or we rely on caching in Registry. Registry handles caching, Storage just provides loadAll?
        // The Interface asks for load(id).

        // Simplification: In FS mode, we might just re-load all if not found? 
        // Or better: The Registry caches it. load(id) is only called when we need a fresh fetch?
        // Let's implement load(id) by checking our known paths or reloading all.

        const filePath = this.filePaths.get(id);
        if (!filePath) {
            // Try reloading all to see if it appeared
            const all = await this.loadAll();
            return all.find(a => a.id === id) || null;
        }

        // If we have a path, reload it
        // Using loader specific single file? Loader doesn't expose single file load easily?
        // reuse loadAll for consistency for now.
        const all = await this.loadAll();
        return all.find(a => a.id === id) || null;
    }

    async save(id: string, _definition: AgentDefinition, _tenantId?: string): Promise<void> {
        // STRICTLY READ-ONLY: Do not write to disk from Studio.
        // This storage implementation is only for SEEDING initial data.
        logger.warn(`[FileSystemAgentStorage] Ignored request to save agent '${id}'. FileSystem storage is read-only.`);
    }

    async delete(id: string): Promise<boolean> {
        // STRICTLY READ-ONLY
        logger.warn(`[FileSystemAgentStorage] Ignored request to delete agent '${id}'. FileSystem storage is read-only.`);
        return false;
    }
}
