export type SchemaDrivenView =
  | "simple-form"
  | "nested-form"
  | "collection-table"
  | "chart";

export interface FieldComputedConfig {
  expression: string;
  dependsOn?: string[];
  precision?: number;
  format?: "currency" | "decimal" | "percentage" | string;
}

export interface FieldUIConfig {
  component?: string;
  placeholder?: string;
  helperText?: string;
  lookupAction?: string;
  lookupLabelKey?: string;
  lookupValueKey?: string;
  computed?: FieldComputedConfig;
}

export interface DynamicFieldSchema {
  name: string;
  label?: string;
  type: "string" | "number" | "boolean" | "date" | "object" | "array";
  description?: string;
  required?: boolean;
  fields?: DynamicFieldSchema[];
  items?: DynamicFieldSchema | DynamicFieldSchema[];
  options?: Array<{ label: string; value: string | number | boolean }>;
  ui?: FieldUIConfig;
}

export interface ChartConfig {
  type?: "bar" | "line";
  xKey?: string;
  yKey?: string;
  seriesKey?: string;
  valueKey?: string;
}

export interface DynamicViewSchema {
  id?: string;
  title?: string;
  type?: "object" | "array" | "chart";
  fields?: DynamicFieldSchema[];
  items?: DynamicFieldSchema | DynamicFieldSchema[];
  view?: {
    type?: string;
    chart?: ChartConfig;
  };
}

export type SchemaData = Record<string, any> | Record<string, any>[] | undefined;

export type ViewSubmitHandler = (payload: any) => void | Promise<void>;
