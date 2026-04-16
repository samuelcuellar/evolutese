import { useEffect, useMemo } from "react";
import { useWatch } from "react-hook-form";
import type { UseFormReturn } from "react-hook-form";
import type { DynamicFieldSchema, FieldComputedConfig } from "../types";
import { cn } from "../utils/cn";
import { getValueByPath } from "../utils/fieldPath";

interface ComputedFieldProps {
  field: DynamicFieldSchema;
  formMethods: UseFormReturn<any>;
  path?: string;
  layout?: "form" | "table";
  hideLabel?: boolean;
}

function evaluateExpression(expression: string, context: Record<string, any>) {
  try {
    // eslint-disable-next-line no-new-func
    const fn = new Function("context", `with (context) { return ${expression}; }`);
    return fn(context);
  } catch {
    return undefined;
  }
}

function formatValue(value: any, config?: FieldComputedConfig) {
  if (value == null) return "";
  if (!config?.format || typeof value !== "number") return value;

  switch (config.format) {
    case "currency":
      return value.toLocaleString(undefined, {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: config.precision ?? 2,
      });
    case "percentage":
      return `${(value * 100).toFixed(config.precision ?? 2)}%`;
    case "decimal":
      return value.toFixed(config.precision ?? 2);
    default:
      return value;
  }
}

export function ComputedField({ field, formMethods, path, layout = "form", hideLabel }: ComputedFieldProps) {
  const name = path ?? field.name;
  const { control, setValue } = formMethods;
  const computedConfig = field.ui?.computed;
  const values = useWatch({ control });

  const nextValue = useMemo(() => {
    if (!computedConfig?.expression) return undefined;
    const dependsOn = computedConfig.dependsOn || [];
    const context =
      dependsOn.length > 0
        ? dependsOn.reduce<Record<string, any>>((acc, dep) => {
            acc[dep] = getValueByPath(values, dep);
            return acc;
          }, {})
        : values || {};
    return evaluateExpression(computedConfig.expression, context);
  }, [computedConfig?.expression, computedConfig?.dependsOn, values]);

  useEffect(() => {
    if (typeof nextValue === "undefined") return;
    setValue(name, nextValue, { shouldDirty: true, shouldValidate: true });
  }, [name, nextValue, setValue]);

  const currentValue = getValueByPath(values, name);
  const displayValue = formatValue(nextValue ?? currentValue, computedConfig);

  return (
    <div className={cn("flex flex-col gap-1", layout === "table" && "min-w-[140px]")}>
      {!hideLabel && (
        <label className="text-sm font-medium text-slate-600" htmlFor={name}>
          {field.label ?? field.name}
        </label>
      )}
      <div
        className={cn(
          "rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-sm text-slate-700",
          layout === "table" && "!border-none !bg-transparent"
        )}
      >
        {displayValue ?? "—"}
      </div>
      {field.description && !hideLabel && (
        <p className="text-xs text-slate-500">{field.description}</p>
      )}
    </div>
  );
}
