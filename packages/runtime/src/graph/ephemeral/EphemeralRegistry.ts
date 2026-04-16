import type { CapabilityToken, DataState, EphemeralCodeEntry } from "../../shared/index";
import type { Instruction, InstructionMap } from "../types";
import { SandboxedExecutor, sandboxedExecutor } from "./SandboxedExecutor";

// ─────────────────────────────────────────────
// Internal entry
// ─────────────────────────────────────────────

interface RegistryEntry<D extends DataState> {
    fn: Instruction<D>;
    source?: string;            // present for code-injected entries
    isEphemeral: boolean;
    capabilities: CapabilityToken[];
}

// ─────────────────────────────────────────────
// EphemeralRegistry
// ─────────────────────────────────────────────

/**
 * EphemeralRegistry — the Dynamic Instruction Registry for Evolutese Runtime.
 *
 * Extends the static `InstructionMap` with:
 *  - O(1) lookup via `Map` (never falls back to O(n) scan)
 *  - Hot-loading instructions from source strings (code injection + JIT)
 *  - Ephemeral tracking — `isEphemeral` entries are marked for auto-purge
 *  - Serialisation of ephemeral code bodies for checkpoint/resume
 *
 * Lookup priority: dynamic registry → static map.
 * Dynamic entries shadow static ones when keys collide.
 *
 * Usage:
 * ```ts
 * const registry = new EphemeralRegistry(myStaticInstructionMap);
 * registry.registerFromSource('calcDiscount', `
 *   const disc = ctx.state.total * 0.1;
 *   return { discount: disc };
 * `, [Capability.read('total'), Capability.write('discount')]);
 *
 * const executor = new GraphExecutor(registry, conditions);
 * ```
 */
export class EphemeralRegistry<D extends DataState = DataState> {

    /** Dynamic entries — O(1) Map lookup */
    private readonly _dynamic = new Map<string, RegistryEntry<D>>();
    /** Static entries from the initial InstructionMap */
    private readonly _static: InstructionMap<D>;
    private readonly _sandbox: SandboxedExecutor;

    constructor(
        staticMap: InstructionMap<D> = {},
        sandbox: SandboxedExecutor = sandboxedExecutor
    ) {
        this._static  = staticMap;
        this._sandbox = sandbox;
    }

    // ── Registration ──────────────────────────────────────────────────────────

    /** Register a permanent instruction (function reference — not serialisable) */
    register(key: string, fn: Instruction<D>): void {
        this._dynamic.set(key, { fn, isEphemeral: false, capabilities: [] });
    }

    /** Register an ephemeral instruction from a function reference */
    registerEphemeral(
        key: string,
        fn: Instruction<D>,
        capabilities: CapabilityToken[] = []
    ): void {
        this._dynamic.set(key, { fn, isEphemeral: true, capabilities });
    }

    /**
     * Register an ephemeral instruction from a source string.
     * Compiles once via SandboxedExecutor.compile() — O(1) subsequent calls.
     *
     * @param key          Instruction key (typically == nodeId for E-Nodes)
     * @param source       Raw async function body (no wrapper needed)
     * @param capabilities Capability tokens enforced by the sandbox
     */
    registerFromSource(
        key: string,
        source: string,
        capabilities: CapabilityToken[] = []
    ): void {
        const fn = this._sandbox.compile<D>(source, capabilities);
        this._dynamic.set(key, { fn, source, isEphemeral: true, capabilities });
    }

    // ── Lookup (O(1)) ─────────────────────────────────────────────────────────

    /** Returns the instruction for `key`, or undefined if not registered */
    get(key: string): Instruction<D> | undefined {
        return this._dynamic.get(key)?.fn ?? (this._static as Record<string, Instruction<D>>)[key];
    }

    has(key: string): boolean {
        return this._dynamic.has(key) || key in this._static;
    }

    /** True when the instruction is registered as ephemeral */
    isEphemeral(key: string): boolean {
        return this._dynamic.get(key)?.isEphemeral ?? false;
    }

    getCapabilities(key: string): CapabilityToken[] {
        return this._dynamic.get(key)?.capabilities ?? [];
    }

    // ── Purge ─────────────────────────────────────────────────────────────────

    /**
     * Remove an ephemeral instruction from the dynamic registry.
     * Called automatically by GraphExecutor when an ephemeral node completes.
     * Returns true if the entry existed and was removed.
     */
    purge(key: string): boolean {
        const entry = this._dynamic.get(key);
        if (!entry?.isEphemeral) return false;
        this._dynamic.delete(key);
        return true;
    }

    // ── Checkpoint serialisation ──────────────────────────────────────────────

    /**
     * Serialise all currently active ephemeral instructions for checkpoint storage.
     * Only entries with a `source` string are included (function-only ephemerals
     * cannot be serialised — they will be lost on resume if not re-registered).
     */
    serializeEphemerals(): Record<string, EphemeralCodeEntry> {
        const result: Record<string, EphemeralCodeEntry> = {};
        for (const [key, entry] of this._dynamic) {
            if (entry.isEphemeral && entry.source !== undefined) {
                result[key] = {
                    instructionKey: key,
                    source: entry.source,
                    capabilities: [...entry.capabilities],
                };
            }
        }
        return result;
    }

    /**
     * Re-hydrate ephemeral instructions from a checkpoint snapshot.
     * Call this after loading a StateSnapshot to restore E-Nodes that were
     * active when execution was paused.
     *
     * Existing entries are NOT overwritten — re-hydration is additive.
     */
    hydrateFromSnapshot(entries: Record<string, EphemeralCodeEntry>): void {
        for (const [key, entry] of Object.entries(entries)) {
            if (!this._dynamic.has(key)) {
                this.registerFromSource(key, entry.source, entry.capabilities);
            }
        }
    }

    /** Total number of dynamically registered entries */
    get dynamicSize(): number { return this._dynamic.size; }

    /** Number of currently active ephemeral entries */
    get ephemeralCount(): number {
        let count = 0;
        for (const e of this._dynamic.values()) { if (e.isEphemeral) count++; }
        return count;
    }
}
