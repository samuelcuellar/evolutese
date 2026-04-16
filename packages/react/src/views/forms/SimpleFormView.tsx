import { useFormSync } from "../hooks/useFormSync";
import { FieldRenderer } from "../common/FieldRenderer";
import type { DynamicViewSchema, SchemaData, ViewSubmitHandler } from "../types";

interface SimpleFormViewProps {
  schema: DynamicViewSchema;
  data?: SchemaData;
  onSubmit?: ViewSubmitHandler;
  onChange?: (values: any) => void;
}

export function SimpleFormView({ schema, data, onSubmit, onChange }: SimpleFormViewProps) {
  const normalizedData = (data as Record<string, any>) ?? {};
  const { formMethods, handleSubmit } = useFormSync({
    schema,
    data: normalizedData,
    onSubmit: async (values) => {
      if (!onSubmit) return;
      await onSubmit(values);
    },
    onChange,
  });

  const fields = schema.fields || [];

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="space-y-6 rounded-3xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-lg shadow-slate-100/20 dark:shadow-black/20"
    >
      {schema.title && <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">{schema.title}</h2>}
      <div className="grid gap-4 md:grid-cols-2">
        {fields.map((field) => (
          <FieldRenderer key={field.name} field={field} formMethods={formMethods} />
        ))}
      </div>


    </form>
  );
}
