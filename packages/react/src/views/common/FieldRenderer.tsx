import { Controller } from "react-hook-form";
import type { UseFormReturn } from "react-hook-form";
import type { DynamicFieldSchema } from "../types";
import { LookupField } from "./LookupField";
import { ComputedField } from "./ComputedField";
import { buildPath } from "../utils/fieldPath";
import { cn } from "../utils/cn";

interface FieldRendererProps {
  field: DynamicFieldSchema;
  formMethods: UseFormReturn<any>;
  path?: string;
  layout?: "form" | "table";
  hideLabel?: boolean;
}

const inputBase =
  "w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-slate-900/40 dark:focus:ring-slate-100/20 disabled:cursor-not-allowed disabled:opacity-50";

export function FieldRenderer({
  field,
  formMethods,
  path,
  layout = "form",
  hideLabel = false,
}: FieldRendererProps) {
  const { control } = formMethods;
  const name = path ?? field.name;
  const description = field.description || field.ui?.helperText;

  if (field.type === "array") {
    return null;
  }

  if (field.ui?.computed) {
    return (
      <ComputedField
        field={field}
        formMethods={formMethods}
        path={name}
        layout={layout}
        hideLabel={hideLabel}
      />
    );
  }

  if (field.type === "object" && field.fields?.length) {
    return (
      <div className="space-y-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-800/40 p-4 shadow-sm">
        {!hideLabel && (
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{field.label ?? field.name}</p>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {field.fields.map((nested) => (
            <FieldRenderer
              key={nested.name}
              field={nested}
              formMethods={formMethods}
              path={buildPath(name, nested.name)}
            />
          ))}
        </div>
      </div>
    );
  }

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: controllerField, fieldState }) => {
        const error = fieldState.error?.message;

        const labelMarkup =
          !hideLabel && (
            <label className="text-sm font-medium text-slate-600 dark:text-slate-400" htmlFor={name}>
              {field.label ?? field.name}
            </label>
          );

        const helperMarkup = description ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{description}</p>
        ) : null;

        if (field.ui?.lookupAction) {
          return (
            <div className={cn("flex flex-col gap-1", layout === "table" && "min-w-[160px]")}>
              {labelMarkup}
              <LookupField
                actionId={field.ui.lookupAction}
                value={controllerField.value}
                onChange={controllerField.onChange}
                placeholder={field.ui.placeholder}
                labelKey={field.ui.lookupLabelKey}
                valueKey={field.ui.lookupValueKey}
              />
              {helperMarkup}
              {error && <p className="text-xs text-rose-500">{error}</p>}
            </div>
          );
        }

        if (field.type === "boolean") {
          return (
            <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm text-slate-700 dark:text-slate-200 shadow-sm transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/50">
              <input
                type="checkbox"
                checked={controllerField.value ?? false}
                onChange={(event) => controllerField.onChange(event.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-slate-900 dark:text-slate-100 focus:ring-slate-900/40"
              />
              {field.label ?? field.name}
            </label>
          );
        }

        const inputProps = {
          id: name,
          placeholder: field.ui?.placeholder,
          required: field.required,
          disabled: false,
          className: cn(
            inputBase,
            layout === "table" && "!rounded-xl !bg-transparent !px-2 !py-1 text-xs"
          ),
        };

        const renderByComponent = () => {
          if (field.ui?.component === "textarea") {
            return (
              <textarea
                {...controllerField}
                {...inputProps}
                rows={3}
                value={controllerField.value ?? ""}
              />
            );
          }
          if (field.ui?.component === "select" || field.options) {
            const selectOptions =
              field.options ||
              (Array.isArray(field.items)
                ? field.items.map((option) => ({
                  label: option.label ?? option.name,
                  value: option.name,
                }))
                : []);
            return (
              <select
                {...controllerField}
                {...inputProps}
                value={controllerField.value == null ? "" : controllerField.value.toString()}
                onChange={(event) => {
                  const rawValue =
                    selectOptions.find((option) => String(option.value) === event.target.value)?.value ??
                    event.target.value;
                  controllerField.onChange(rawValue);
                }}
              >
                <option value="">Select an option</option>
                {selectOptions.map((option) => (
                  <option key={option.value?.toString()} value={option.value?.toString()}>
                    {option.label ?? option.value}
                  </option>
                ))}
              </select>
            );
          }
          return null;
        };

        const componentOverride = renderByComponent();
        const baseInput =
          componentOverride ??
          (() => {
            switch (field.type) {
              case "number":
                return (
                  <input
                    type="number"
                    {...controllerField}
                    {...inputProps}
                    value={controllerField.value ?? ""}
                    onChange={(event) =>
                      controllerField.onChange(
                        event.target.value === "" ? undefined : Number(event.target.value)
                      )
                    }
                  />
                );
              case "date":
                return (
                  <input
                    type="date"
                    {...controllerField}
                    {...inputProps}
                    value={controllerField.value ?? ""}
                  />
                );
              default:
                return (
                  <input
                    type="text"
                    {...controllerField}
                    {...inputProps}
                    value={controllerField.value ?? ""}
                  />
                );
            }
          })();

        return (
          <div className="flex flex-col gap-1">
            {labelMarkup}
            {baseInput}
            {helperMarkup}
            {error && <p className="text-xs text-rose-500">{error}</p>}
          </div>
        );
      }}
    />
  );
}
