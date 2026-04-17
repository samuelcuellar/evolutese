import { useState, useCallback } from 'react';
import { useEvolutese } from '../providers/EvoluteseProvider';
import { consumeEvoluteseStream } from '@evolutese/runtime/client';

export interface UseEvoluteseActionOptions<TResponse> {
  endpoint?: string;
  defaultThreadId?: string;
  tenantId?: string;
  onEvent?: (event: any) => void;
  onComplete?: (data: TResponse) => void;
  onError?: (error: unknown) => void;
}

export function useEvoluteseAction<TResponse = any>(
  options?: UseEvoluteseActionOptions<TResponse>
) {
  const context = useEvolutese();
  
  const [isPending, setIsPending] = useState(false);
  const [stream, setStream] = useState<any[]>([]);
  const [data, setData] = useState<TResponse | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const execute = useCallback(async (payload: any): Promise<TResponse | null> => {
    // Resolve endpoint: hook option > context > throw
    const resolvedEndpoint = options?.endpoint || context.apiEndpoint;
    if (!resolvedEndpoint) {
      throw new Error("useEvoluteseAction requires an apiEndpoint. Provide it in EvoluteseProvider or as an option.");
    }

    setIsPending(true);
    setStream([]);
    setError(null);
    setData(null);

    let lastData: TResponse | null = null;
    
    // Auto-generate a threadId local scope or use default from payload/options
    const threadId = payload.threadId || options?.defaultThreadId || `thread_${Date.now()}`;
    const resolvedTenantId = options?.tenantId || context.tenantId;

    const runPayload = {
      ...payload,
      threadId,
      ...(resolvedTenantId ? { tenant_id: resolvedTenantId } : {})
    };

    try {
      const lastData = await consumeEvoluteseStream<TResponse>({
        endpoint: resolvedEndpoint,
        body: runPayload,
        onEvent: (eventData: any) => {
          if (options?.onEvent) options.onEvent(eventData);
          
          if (eventData.type) {
            setStream(prev => [...prev, eventData]);
            
            if (eventData.type === "COMPLETE") {
              const responseData = eventData.data as TResponse;
              setData(responseData);
              if (options?.onComplete) options.onComplete(responseData);
            } else if (eventData.type === "ERROR") {
              const errMessage = eventData.error || eventData.message || "Unknown execution error";
              if (options?.onError) options.onError(new Error(errMessage));
            }
          }
        }
      });
      return lastData;
    } catch (e: any) {
      setError(e);
      if (options?.onError) options.onError(e);
      throw e;
    } finally {
      setIsPending(false);
    }
  }, [options, context]);

  return { execute, isPending, stream, data, error };
}
