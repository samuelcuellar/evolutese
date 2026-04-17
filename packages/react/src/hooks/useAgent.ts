import { useState, useCallback, useRef } from 'react';
import { useEvolutese } from '../providers/EvoluteseProvider';
import { consumeEvoluteseStream } from '@evolutese/runtime/client';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AgentStatus = 'idle' | 'running' | 'streaming' | 'error';

/**
 * The shape of the agent's accumulated state.
 * Intentionally generic — no chat/UI assumptions.
 */
export interface AgentState<TData = unknown> {
  /** Structured data returned by the last execution (result payload). */
  data: TData | null;
  /** Ordered list of raw SSE events received during execution. */
  events: AgentEvent[];
  /** Optional message list — only populated if the agent emits message events. */
  messages: AgentMessage[];
}

export interface AgentEvent {
  type: string;
  [key: string]: unknown;
}

export interface AgentMessage {
  role: 'user' | 'agent';
  content: string;
  timestamp: string;
}

/**
 * Input to useAgent.send().
 * Mirrors the Evolutese event protocol:
 *   { type, payload }  — structured event
 *   { text }           — free-text (maps to user.message internally)
 */
export type AgentSendInput =
  | { type: string; payload?: Record<string, unknown> }
  | { text: string; threadId?: string };

export interface UseAgentOptions<TData = unknown> {
  /** HTTP endpoint to POST events to. Falls back to EvoluteseProvider.apiEndpoint. */
  endpoint?: string;
  /** Stable thread ID. Defaults to auto-generated per send() call if omitted. */
  threadId?: string;
  /** Tenant ID. Falls back to EvoluteseProvider.tenantId. */
  tenantId?: string;
  /** Called on every raw SSE event. */
  onEvent?: (event: AgentEvent) => void;
  /** Called when the execution completes successfully. */
  onComplete?: (data: TData) => void;
  /** Called on any execution error. */
  onError?: (error: Error) => void;
}

export interface UseAgentReturn<TData = unknown> {
  state: AgentState<TData>;
  status: AgentStatus;
  error: Error | null;
  /**
   * Dispatch an event to the agent.
   * Accepts either a structured event { type, payload } or free-text { text }.
   */
  send: (input: AgentSendInput) => Promise<TData | null>;
  /** Reset local state back to idle. Does not cancel in-flight requests. */
  reset: () => void;
}

// ---------------------------------------------------------------------------
// Initial state factory
// ---------------------------------------------------------------------------

function initialState<TData>(): AgentState<TData> {
  return { data: null, events: [], messages: [] };
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * useAgent — generic, headless agent hook.
 *
 * Does NOT assume:
 *   - a chat UI
 *   - a specific event structure
 *   - any Evolutese-specific view schema
 *
 * Does guarantee:
 *   - a stable `state` object (data, events, messages)
 *   - a `status` flag (idle | running | streaming | error)
 *   - a `send(event)` dispatcher
 *   - a `reset()` helper
 */
export function useAgent<TData = unknown>(
  options?: UseAgentOptions<TData>
): UseAgentReturn<TData> {
  const context = useEvolutese();

  const [state, setState] = useState<AgentState<TData>>(initialState<TData>);
  const [status, setStatus] = useState<AgentStatus>('idle');
  const [error, setError] = useState<Error | null>(null);

  // Stable thread ID across calls (if not provided via options).
  const threadRef = useRef<string>(options?.threadId ?? `thread_${Date.now()}`);

  const send = useCallback(
    async (input: AgentSendInput): Promise<TData | null> => {
      const resolvedEndpoint = options?.endpoint ?? context.apiEndpoint;
      if (!resolvedEndpoint) {
        throw new Error(
          'useAgent requires an apiEndpoint. Provide it in EvoluteseProvider or useAgent options.'
        );
      }

      const resolvedTenantId = options?.tenantId ?? context.tenantId;
      const resolvedThreadId = options?.threadId ?? threadRef.current;

      // Normalize input to a HTTP body.
      const body: Record<string, unknown> = {
        threadId: resolvedThreadId,
        ...(resolvedTenantId ? { tenant_id: resolvedTenantId } : {}),
        ...('text' in input
          ? { text: input.text }
          : { type: input.type, ...(input.payload ?? {}) }),
      };

      // Prepend user message if this is a text interaction.
      if ('text' in input) {
        setState((prev) => ({
          ...prev,
          messages: [
            ...prev.messages,
            { role: 'user', content: input.text, timestamp: new Date().toISOString() },
          ],
        }));
      }

      setStatus('running');
      setError(null);

      try {
        const result = await consumeEvoluteseStream<TData>({
          endpoint: resolvedEndpoint,
          body,
          onEvent: (raw: any) => {
            const ev = raw as AgentEvent;

            // Update streaming status on first token-level event.
            setStatus('streaming');

            setState((prev) => {
              const next: AgentState<TData> = {
                ...prev,
                events: [...prev.events, ev],
              };

              // Extract agent message from chat-style events.
              if (
                ev.type === 'AGENT_MESSAGE' &&
                typeof (ev as any).content === 'string'
              ) {
                next.messages = [
                  ...prev.messages,
                  {
                    role: 'agent',
                    content: (ev as any).content as string,
                    timestamp: new Date().toISOString(),
                  },
                ];
              }

              // Capture final data on COMPLETE.
              if (ev.type === 'COMPLETE' && (ev as any).data !== undefined) {
                next.data = (ev as any).data as TData;
                options?.onComplete?.(next.data!);
              }

              return next;
            });

            options?.onEvent?.(ev);
          },
        });

        // `consumeEvoluteseStream` resolves with the last COMPLETE data.
        if (result !== null && result !== undefined) {
          setState((prev) => ({ ...prev, data: result }));
        }

        setStatus('idle');
        return result ?? null;
      } catch (err) {
        const e = err instanceof Error ? err : new Error(String(err));
        setError(e);
        setStatus('error');
        options?.onError?.(e);
        throw e;
      }
    },
    [options, context]
  );

  const reset = useCallback(() => {
    setState(initialState<TData>());
    setStatus('idle');
    setError(null);
    threadRef.current = options?.threadId ?? `thread_${Date.now()}`;
  }, [options?.threadId]);

  return { state, status, error, send, reset };
}
