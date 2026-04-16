import { logger } from "../shared/index";

/**
 * Interface for long-term semantic memory operations
 */
export interface IMemoryStore {
    /**
     * Initializes the memory store connection and schemas
     */
    init(): Promise<void>;

    /**
     * Generates embeddings and stores a document/fact for long-term retrieval
     */
    store(tenantId: string, userId: string | undefined, content: string, metadata?: Record<string, unknown>): Promise<string>;

    /**
     * Performs a semantic search against stored documents
     */
    search(tenantId: string, userId: string | undefined, query: string, limit?: number): Promise<Array<{
        content: string;
        similarity: number;
        metadata?: Record<string, unknown>;
    }>>;
}

/**
 * Mock implementation of Memory Store using in-memory arrays.
 * In a real environment, this would use pgvector via Prisma.
 */
export class InMemoryMemoryStore implements IMemoryStore {
    private records: Array<{
        id: string;
        tenantId: string;
        userId?: string;
        content: string;
        metadata?: Record<string, unknown>;
        // Mocking vector merely as string for now
        embeddingPath: string;
    }> = [];

    async init(): Promise<void> {
        logger.info("[MemoryStore] Initialized (Mock Vector Store)");
    }

    async store(tenantId: string, userId: string | undefined, content: string, metadata?: Record<string, unknown>): Promise<string> {
        const id = `mem_${Date.now()}`;
        this.records.push({
            id,
            tenantId,
            userId,
            content,
            metadata,
            embeddingPath: content, // Mock encoding
        });
        logger.debug(`[MemoryStore] Stored fact: ${content.substring(0, 50)}...`, { tenantId, userId });
        return id;
    }

    async search(tenantId: string, userId: string | undefined, query: string, limit: number = 5): Promise<Array<{
        content: string;
        similarity: number;
        metadata?: Record<string, unknown>;
    }>> {
        // Basic text match for mock purposes (real implementation uses cosine similarity on pgvector)
        const matches = this.records
            .filter(r => r.tenantId === tenantId && (!userId || r.userId === userId))
            .filter(r => r.content.toLowerCase().includes(query.toLowerCase()) || query.toLowerCase().includes(r.content.toLowerCase().split(' ')[0]))
            .map(r => ({
                content: r.content,
                similarity: 0.8, // Mock similarity score
                metadata: r.metadata
            }));

        logger.debug(`[MemoryStore] Searched for: "${query}". Found ${matches.length} hits.`, { tenantId });
        return matches.slice(0, limit);
    }
}

// Export a singleton instance representing the DB connection
export const memoryStore = new InMemoryMemoryStore();
