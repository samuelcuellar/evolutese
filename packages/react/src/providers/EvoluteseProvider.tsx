import React, { createContext, useContext, ReactNode } from 'react';

export type EvoluteseContextType = {
  executeAction?: (payload: any) => Promise<any>;
  getAgentConfig?: (agentId: string) => Promise<any>;
  apiEndpoint?: string;
  tenantId: string | null;
  demoMode?: boolean;
};

const EvoluteseContext = createContext<EvoluteseContextType | undefined>(undefined);

export function EvoluteseProvider({ 
    children, 
    executeAction, 
    getAgentConfig, 
    apiEndpoint,
    tenantId,
    demoMode
}: EvoluteseContextType & { children: ReactNode }) {
  return (
    <EvoluteseContext.Provider value={{ executeAction, getAgentConfig, apiEndpoint, tenantId, demoMode }}>
      {children}
    </EvoluteseContext.Provider>
  );
}

export function useEvolutese() {
  const context = useContext(EvoluteseContext);
  if (!context) throw new Error("useEvolutese must be used within EvoluteseProvider");
  return context;
}
