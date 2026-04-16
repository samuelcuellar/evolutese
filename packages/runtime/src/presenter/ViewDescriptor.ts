// Re-exports ViewDescriptorField and ViewDescriptor from runtime types.
// This file only provides the buildDescriptor utility used by RuntimePresenter.
export type { ViewDescriptorField, ViewDescriptor } from "../shared/index";
import type { ViewDescriptorField, ViewDescriptor } from "../shared/index";

export function buildDescriptor(schema: {
  title?: string;
  parameters?: Record<
    string,
    {
      type?: string;
      prompt?: string;
      description?: string;
      required?: boolean;
      section?: string;
      order?: number;
      component?: string;
      /** Nested item schema for array fields */
      items?: Record<string, { type?: string; description?: string }>;
      /** Nested schema for object fields */
      fields?: Record<string, { type?: string; description?: string }>;
    }
  >;
  required?: string[];
}): ViewDescriptor {
  if (!schema?.parameters) {
    return { title: schema?.title, fields: [] };
  }

  const requiredSet = new Set(schema.required || []);
  const fields: ViewDescriptorField[] = Object.entries(schema.parameters).map(
    ([name, descriptor]) => {
      const label = descriptor?.prompt || descriptor?.description || name;
      const hint =
        descriptor?.prompt && descriptor?.description ? descriptor.description : undefined;
      return {
        name,
        label,
        type: descriptor?.type || "string",
        required: descriptor?.required ?? requiredSet.has(name),
        hint,
        section: descriptor?.section,
        order: descriptor?.order,
        component: descriptor?.component,
        items:
          descriptor?.type === "array" && descriptor?.items
            ? Object.entries(descriptor.items).map(([itemName, itemDef]) => ({
                name: itemName,
                label: itemDef.description || itemName,
                type: (itemDef.type as string) || "string",
              } as ViewDescriptorField))
            : undefined,
        fields:
          descriptor?.type === "object" && descriptor?.fields
            ? Object.entries(descriptor.fields).map(([fieldName, fieldDef]) => ({
                name: fieldName,
                label: fieldDef.description || fieldName,
                type: (fieldDef.type as string) || "string",
              } as ViewDescriptorField))
            : undefined,
      };
    }
  );

  return { title: schema.title, fields };
}
