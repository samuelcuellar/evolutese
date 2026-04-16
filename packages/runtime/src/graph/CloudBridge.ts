import type {
    DataState,
    TopologyDiff,
    SyncResult,
    StateSnapshot,
} from "../shared/index";
import type { StateContainer } from "./StateContainer";
import { EvolutionEngine } from "./EvolutionEngine";
import type { InstructionMap, ConditionMap } from "./types";

// ─────────────────────────────────────────────
// Configuration
// ─────────────────────────────────────────────

export interface CloudBridgeConfig {
    /** Full URL of the Evolutese Cloud sync endpoint */
    endpoint: string;
    apiKey?: string;
    /** Extra headers (e.g. X-Tenant-ID) */
    headers?: Record<string, string>;
    /** Request timeout in ms.  Default: 10_000 */
    timeoutMs?: number;
}

// ─────────────────────────────────────────────
// CloudBridge
// ─────────────────────────────────────────────

/**
 * CloudBridge — syncs the evolved local graph topology with Evolutese Cloud.
 *
 * Uses native `fetch` (browser + Node 18+) — zero external dependencies.
 *
 * Sync protocol:
 *  1. Compute a `TopologyDiff` between the last synced snapshot and the current
 *     topology (version numbers serve as lamport timestamps).
 *  2. If no structural changes exist, return early (no network call).
 *  3. POST the diff + executionId + data state to the cloud endpoint.
 *  4. On success: update `container.execution.lastSyncedTopology`.
 *
 * The diff payload is intentionally minimal — only structural deltas (added/removed
 * nodes and edges).  Condition functions are never sent (they live in the client's
 * InstructionMap).
 */
export class CloudBridge<D extends DataState = DataState> {

    private readonly evolution: EvolutionEngine<D>;

    constructor(
        private readonly config: CloudBridgeConfig,
        instructions: InstructionMap<D> = {},
        conditions: ConditionMap<D> = {}
    ) {
        this.evolution = new EvolutionEngine(instructions, conditions);
    }

    // ── Public ────────────────────────────────────────────────────────────────

    /**
     * Diff the local topology against the last synced version and push changes.
     *
     * Returns immediately (no network call) when:
     *  - No prior sync exists and topology has no mutations (version === 0)
     *  - The topology version has not changed since the last sync
     */
    async syncWithCloud(container: StateContainer<D>): Promise<SyncResult> {
        const current = container.topology;
        const lastSynced = container.execution.lastSyncedTopology;

        // Nothing to sync
        if (!lastSynced && current.version === 0) {
            return this._noopResult(current.version);
        }

        const baseline = lastSynced ?? this._emptyTopology(current.startNode);
        const diff = this.evolution.diff(baseline, current);

        // No structural changes
        if (this._diffIsEmpty(diff)) {
            return this._noopResult(current.version);
        }

        const payload: SyncPayload<D> = {
            executionId: container.executionId,
            diff,
            snapshot: container.snapshot(),
        };

        try {
            const serverVersion = await this._post(payload);

            // Record successful sync
            container.setLastSyncedTopology(current);

            const result: SyncResult = {
                synced: true,
                diff,
                serverVersion,
            };

            return result;
        } catch (err) {
            return {
                synced: false,
                diff,
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }

    // ── Private helpers ───────────────────────────────────────────────────────

    private async _post(payload: SyncPayload<D>): Promise<number | undefined> {
        const { endpoint, apiKey, headers = {}, timeoutMs = 10_000 } = this.config;

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);

        try {
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
                    ...headers,
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            if (!res.ok) {
                throw new Error(`[CloudBridge] Server responded ${res.status}: ${await res.text()}`);
            }

            const body = await (res.json() as Promise<Record<string, unknown>>).catch((): Record<string, unknown> => ({}));
            return typeof body['version'] === 'number' ? body['version'] : undefined;
        } finally {
            clearTimeout(timer);
        }
    }

    private _diffIsEmpty(diff: TopologyDiff): boolean {
        return (
            diff.addedNodes.length === 0 &&
            diff.removedNodeIds.length === 0 &&
            diff.addedEdges.length === 0 &&
            diff.removedEdges.length === 0 &&
            !diff.startNodeChanged
        );
    }

    private _noopResult(version: number): SyncResult {
        return {
            synced: false,
            diff: {
                versionFrom: version,
                versionTo: version,
                addedNodes: [],
                removedNodeIds: [],
                addedEdges: [],
                removedEdges: [],
            },
        };
    }

    private _emptyTopology(startNode: string) {
        return {
            version: 0,
            startNode,
            nodes: {} as Record<string, any>,
            edges: [],
        };
    }
}

// ─────────────────────────────────────────────
// Internal payload type
// ─────────────────────────────────────────────

interface SyncPayload<D extends DataState> {
    executionId: string;
    diff: TopologyDiff;
    snapshot: StateSnapshot<D>;
}
