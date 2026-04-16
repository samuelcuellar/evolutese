import { useMemo } from "react";
import type { ReactNode } from "react";
import { SimpleFormView } from "./forms/SimpleFormView";
import { NestedListFormView } from "./forms/NestedListFormView";
import { CollectionTableView } from "./forms/CollectionTableView";
import { ChartView } from "./forms/ChartView";
import { useSchemaInterpreter } from "./hooks/useSchemaInterpreter";
import type { DynamicViewSchema, SchemaData, ViewSubmitHandler } from "./types";

interface ViewBuilderProps {
  schema?: DynamicViewSchema | null;
  data?: SchemaData;
  onSubmit?: ViewSubmitHandler;
  onChange?: (value: any) => void;
  fallback?: ReactNode;
}

export function ViewBuilder({ schema, data, onSubmit, onChange, fallback }: ViewBuilderProps) {
  const viewKind = useSchemaInterpreter(schema);

  if (!schema) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        {fallback ?? "Schema not provided."}
      </div>
    );
  }

  const sharedProps = useMemo(
    () => ({
      schema,
      data,
      onSubmit,
      onChange,
    }),
    [schema, data, onSubmit, onChange]
  );

  switch (viewKind) {
    case "chart":
      return <ChartView {...sharedProps} />;
    case "collection-table":
      return <CollectionTableView {...sharedProps} />;
    case "nested-form":
      return <NestedListFormView {...sharedProps} />;
    case "simple-form":
    default:
      return <SimpleFormView {...sharedProps} />;
  }
}

export default ViewBuilder;
