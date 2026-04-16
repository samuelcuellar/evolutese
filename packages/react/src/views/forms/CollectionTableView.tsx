import { useMemo } from "react";
import { useFieldArray } from "react-hook-form";
import { useFormSync } from "../hooks/useFormSync";
import { EditableTable } from "../common/EditableTable";
import type { DynamicFieldSchema, DynamicViewSchema, SchemaData, ViewSubmitHandler } from "../types";

interface CollectionTableViewProps {
  schema: DynamicViewSchema;
  data?: SchemaData;
  onSubmit?: ViewSubmitHandler;
  onChange?: (values: any) => void;
}

export function CollectionTableView({ schema, data, onSubmit, onChange }: CollectionTableViewProps) {
  const tableField: DynamicFieldSchema = useMemo(
    () => ({
      name: "rows",
      label: schema.title ?? "Collection",
      type: "array",
      description: schema.view?.type,
      items: schema.items,
    }),
    [schema]
  );

  const defaultValues = useMemo(
    () => ({
      rows: Array.isArray(data) ? data : [],
    }),
    [data]
  );

  const { formMethods, handleSubmit } = useFormSync({
    schema,
    data: defaultValues,
    onSubmit: async (values) => {
      if (!onSubmit) return;
      await onSubmit(values.rows);
    },
    onChange: (values) => {
      onChange?.(values.rows);
    },
  });

  const fieldArray = useFieldArray({
    control: formMethods.control,
    name: "rows",
  });

  return (
    <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-slate-100 bg-white p-6 shadow-lg">
      {schema.title && <h2 className="text-xl font-semibold text-slate-900">{schema.title}</h2>}

      <EditableTable name="rows" field={tableField} formMethods={formMethods} fieldArray={fieldArray} />

      <div className="flex justify-end">
        <button
          type="submit"
          className="rounded-full bg-slate-900 px-6 py-2 text-sm font-semibold text-white shadow-lg"
        >
          Save
        </button>
      </div>
    </form>
  );
}
