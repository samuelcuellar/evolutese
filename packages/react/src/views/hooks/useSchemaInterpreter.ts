import { useMemo } from "react";
import type { DynamicFieldSchema, DynamicViewSchema, SchemaDrivenView } from "../types";

function fieldHasArray(field: DynamicFieldSchema): boolean {
  if (field.type === "array") return true;
  if (Array.isArray(field.items)) return true;
  if (field.items && !Array.isArray(field.items)) {
    const nested = field.items as DynamicFieldSchema;
    if (nested.type === "array") return true;
    if (nested.fields) {
      return nested.fields.some(fieldHasArray);
    }
  }
  return (field.fields || []).some(fieldHasArray);
}

export function useSchemaInterpreter(schema?: DynamicViewSchema | null): SchemaDrivenView {
  return useMemo<SchemaDrivenView>(() => {
    if (!schema) return "simple-form";
    if (schema.view?.type === "chart" || schema.type === "chart" || schema.view?.chart) {
      return "chart";
    }
    if (schema.type === "array") {
      return "collection-table";
    }

    const fields = schema.fields || [];
    const hasArray = fields.some((field) => fieldHasArray(field));

    if (hasArray) {
      return "nested-form";
    }

    return "simple-form";
  }, [schema]);
}
