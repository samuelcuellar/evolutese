import { useMemo } from "react";
import { useFieldArray } from "react-hook-form";
import { useFormSync } from "../hooks/useFormSync";
import { FieldRenderer } from "../common/FieldRenderer";
import { EditableTable } from "../common/EditableTable";
import type { DynamicViewSchema, SchemaData, ViewSubmitHandler } from "../types";

interface NestedListFormViewProps {
  schema: DynamicViewSchema;
  data?: SchemaData;
  onSubmit?: ViewSubmitHandler;
  onChange?: (values: any) => void;
}

export function NestedListFormView({ schema, data, onSubmit, onChange }: NestedListFormViewProps) {
  const arrayField = (schema.fields || []).find(
    (field) => field.type === "array" || Array.isArray(field.items)
  );
  const arrayFieldName = arrayField?.name ?? "items";

  const defaultValues = useMemo(() => {
    const base = (data && !Array.isArray(data) ? { ...(data as Record<string, any>) } : {}) as Record<
      string,
      any
    >;
    if (!Array.isArray(base[arrayFieldName])) {
      base[arrayFieldName] = [];
    }
    return base;
  }, [arrayFieldName, data]);

  const { formMethods, handleSubmit } = useFormSync({
    schema,
    data: defaultValues,
    onSubmit: async (values) => {
      if (!onSubmit) return;
      await onSubmit(values);
    },
    onChange,
  });

  const fieldArray = useFieldArray({
    control: formMethods.control,
    name: arrayFieldName,
  });

  const simpleFields = useMemo(
    () => (schema.fields || []).filter((field) => field.name !== arrayFieldName),
    [schema, arrayFieldName]
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-100 bg-white p-6 shadow-lg">
      {schema.title && <h2 className="text-xl font-semibold text-slate-900">{schema.title}</h2>}

      <div className="grid gap-4 md:grid-cols-2">
        {simpleFields.map((field) => (
          <FieldRenderer key={field.name} field={field} formMethods={formMethods} />
        ))}
      </div>

      {arrayField && (
        <EditableTable
          name={arrayFieldName}
          field={arrayField}
          formMethods={formMethods}
          fieldArray={fieldArray}
        />
      )}


    </form>
  );
}
