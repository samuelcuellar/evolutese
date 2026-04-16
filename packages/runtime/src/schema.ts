import { AgentDescribeResult, AgentParameterDescriptor, AgentDescribeSource } from "./types/agent.types";

/**
 * Convert a JSON Schema-like object to an AgentDescribeResult.
 * Returns null if schema is invalid or has no properties.
 */
export function jsonSchemaToDescribe(
  action: string,
  schema: any,
  prompt?: string,
  source: AgentDescribeSource = "agent_output"
): AgentDescribeResult | null {
  if (!schema || typeof schema !== "object") return null;

  // Handle Array: use items properties as the described fields
  let targetSchema = schema;
  if (schema.type === 'array' && schema.items && typeof schema.items === 'object') {
    targetSchema = schema.items;
  }

  const properties = (targetSchema as any).properties;
  if (!properties || typeof properties !== "object") return null;

  const required = Array.isArray((targetSchema as any).required)
    ? (targetSchema as any).required.filter((f: unknown): f is string => typeof f === "string")
    : [];

  const parameters: Record<string, AgentParameterDescriptor> = {};
  for (const [key, descriptor] of Object.entries<any>(properties)) {
    if (!descriptor || typeof descriptor !== "object") continue;

    const p: AgentParameterDescriptor = {
      required: required.includes(key),
    };
    if (typeof descriptor.type === "string") p.type = descriptor.type;
    if (typeof descriptor.description === "string") p.description = descriptor.description;
    if (Array.isArray(descriptor.examples) && descriptor.examples.length > 0) p.example = descriptor.examples[0];
    if (Array.isArray(descriptor.enum)) p.prompt = `Valid options: ${descriptor.enum.join(", ")}`;

    // Per-field UI Metadata (legacy / fallback)
    if (typeof descriptor["x-ui-section"] === "string") p.section = descriptor["x-ui-section"];
    if (typeof descriptor["x-ui-order"] === "number") p.order = descriptor["x-ui-order"];
    if (typeof descriptor["x-ui-component"] === "string") p.component = descriptor["x-ui-component"];

    // For array fields, carry the items.properties so the form can render columns
    if (descriptor.type === "array" && descriptor.items?.properties) {
      p.items = descriptor.items.properties;
    }

    // For object fields, carry the properties so the form can render nested fields
    if (descriptor.type === "object" && descriptor.properties) {
      p.fields = descriptor.properties;
    }

    parameters[key] = p;
  }

  // Top-level x-ui-properties takes precedence over per-field annotations
  const uiProperties = (targetSchema as any)["x-ui-properties"];
  if (uiProperties && typeof uiProperties === "object") {
    const sections: Array<{ title: string; fields: string[] }> = Array.isArray(uiProperties.sections)
      ? uiProperties.sections
      : [];

    sections.forEach((section, sectionIdx) => {
      if (!section.title || !Array.isArray(section.fields)) return;
      section.fields.forEach((fieldName, fieldIdx) => {
        if (parameters[fieldName]) {
          // Section index * 100 + field index gives global ordering
          parameters[fieldName].section = section.title;
          parameters[fieldName].order = sectionIdx * 100 + fieldIdx + 1;
        }
      });
    });
  }

  const optional = Object.keys(parameters).filter((k) => !required.includes(k));

  return {
    action,
    prompt,
    required,
    optional,
    parameters,
    source,
  };
}

/**
 * Build a simple view descriptor-like object from AgentDescribeResult.
 * Consumer can map this to their specific view model.
 */
export function describeToViewDescriptor(schema: AgentDescribeResult): {
  title?: string;
  fields: Array<{ name: string; label: string; type: string; required: boolean; hint?: string }>;
} {
  const fields = Object.entries(schema.parameters).map(([name, d]) => ({
    name,
    label: d.prompt || d.description || name,
    type: d.type || "string",
    required: d.required ?? schema.required.includes(name),
    hint: d.description,
  }));
  return { title: undefined, fields };
}
