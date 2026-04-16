import { Thread, ThreadMessage, logger } from "../shared/index";
import { v4 as uuidv4 } from "uuid";
import { memoryStore, IMemoryStore } from "./MemoryStore";

export interface IThreadManager {
    /**
     * Create or retrieve a thread
     */
    getOrCreateThread(threadId: string, tenantId: string, userId?: string): Promise<Thread>;

    /**
     * Appends a message to the thread
     */
    addMessage(threadId: string, message: Omit<ThreadMessage, "id" | "createdAt">): Promise<ThreadMessage>;

    /**
     * Retrieves full thread context including pre-fetched RAG injections
     */
    getThreadContext(threadId: string, queryForRag?: string): Promise<ThreadMessage[]>;

    /**
     * Extracts a fact to long-term memory
     */
    memorizeFact(threadId: string, fact: string): Promise<void>;
}

export class InMemoryThreadManager implements IThreadManager {
    private threads = new Map<string, Thread>();
    private memoryStore: IMemoryStore;

    constructor(store: IMemoryStore = memoryStore) {
        this.memoryStore = store;
    }

    async getOrCreateThread(threadId: string, tenantId: string, userId?: string): Promise<Thread> {
        if (!this.threads.has(threadId)) {
            const thread: Thread = {
                id: threadId,
                tenantId,
                userId,
                messages: [],
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            this.threads.set(threadId, thread);
            logger.debug(`[ThreadManager] Created new thread: ${threadId}`);
        }
        return this.threads.get(threadId)!;
    }

    async addMessage(threadId: string, messageData: Omit<ThreadMessage, "id" | "createdAt">): Promise<ThreadMessage> {
        const thread = this.threads.get(threadId);
        if (!thread) {
            throw new Error(`Thread ${threadId} not found. Call getOrCreateThread first.`);
        }

        const message: ThreadMessage = {
            id: `msg_${uuidv4()}`,
            ...messageData,
            createdAt: new Date().toISOString()
        };

        thread.messages.push(message);
        thread.updatedAt = new Date().toISOString();

        // Auto-memorize relevant user assertions (Background Task)
        if (message.role === "user" && message.content && message.content.length > 20) {
            // Fire and forget fact extraction for demonstration
            this.memorizeFact(threadId, message.content).catch(e => logger.error(`[ThreadManager] Failed to memorize fact: ${e}`));
        }

        return message;
    }

    async getThreadContext(threadId: string, queryForRag?: string): Promise<ThreadMessage[]> {
        const thread = this.threads.get(threadId);
        if (!thread) return [];

        let contextMessages: ThreadMessage[] = [];

        // 1. Pre-fetch from Long-Term Memory (RAG)
        if (queryForRag) {
            try {
                const facts = await this.memoryStore.search(thread.tenantId, thread.userId, queryForRag, 3);
                if (facts.length > 0) {
                    const ragContext = facts.map(f => f.content).join("\n- ");
                    contextMessages.push({
                        id: `sys_rag_${Date.now()}`,
                        role: "system",
                        content: `[Recall from Long-Term Memory]\n- ${ragContext}`,
                        createdAt: new Date().toISOString(),
                        metadata: { isRagContext: true }
                    });
                    logger.debug(`[ThreadManager] Injected ${facts.length} facts via RAG into thread ${threadId}`);
                }
            } catch (err) {
                logger.error(`[ThreadManager] RAG fetch failed: ${err}`);
            }
        }

        // 2. Append Short-Term Memory (The recent chat history)
        // In a real system, we'd truncate/summarize if the context window is too large.
        contextMessages = [...contextMessages, ...thread.messages];

        return contextMessages;
    }

    async memorizeFact(threadId: string, fact: string): Promise<void> {
        const thread = this.threads.get(threadId);
        if (!thread) return;

        await this.memoryStore.store(thread.tenantId, thread.userId, fact, { sourceThread: threadId });
    }
}

export const threadManager = new InMemoryThreadManager();
