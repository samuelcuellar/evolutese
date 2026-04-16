export interface EvoluteseConfig {
  databaseUrl?: string;
  apiKey?: string;
  provider?: string;
  model?: string;
  catalog?: any;
  connectors?: Record<string, any>;
  catalogSync?: 'local' | 'dynamic' | 'github';
}

export function defineEvoluteseConfig(config: EvoluteseConfig): EvoluteseConfig {
  return config;
}
