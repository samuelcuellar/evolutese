import { AgentDefinition } from "@evolutese/runtime";

export interface AgentStorage {
    loadAll(tenantId?: string): Promise<AgentDefinition[]>;
    load(id: string, tenantId?: string): Promise<AgentDefinition | null>;
    save(id: string, definition: AgentDefinition, tenantId?: string): Promise<void>;
    delete(id: string): Promise<boolean>;
}
