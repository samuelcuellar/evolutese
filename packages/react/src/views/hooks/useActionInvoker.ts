import { useCallback, useState } from "react";

export interface ActionInvokeResult<T = any> {
  data: T | null;
  error: Error | null;
  loading: boolean;
  invoke: (actionId: string, params?: Record<string, any>, init?: RequestInit) => Promise<T>;
}

export function useActionInvoker(basePath = "/actions"): ActionInvokeResult {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [data, setData] = useState<any>(null);

  const invoke = useCallback(
    async (actionId: string, params?: Record<string, any>, init?: RequestInit) => {
      if (!actionId) {
        throw new Error("Action id is required to invoke an action.");
      }

      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`${basePath}/${actionId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
          body: params ? JSON.stringify(params) : undefined,
          ...init,
        });

        if (!response.ok) {
          throw new Error(`Action ${actionId} failed with status ${response.status}.`);
        }

        const payload = (await response.json()) as any;
        setData(payload);
        setLoading(false);
        return payload;
      } catch (err) {
        const parsedError = err instanceof Error ? err : new Error(String(err));
        setError(parsedError);
        setData(null);
        setLoading(false);
        throw parsedError;
      }
    },
    [basePath]
  );

  return {
    data,
    error,
    loading,
    invoke,
  };
}
