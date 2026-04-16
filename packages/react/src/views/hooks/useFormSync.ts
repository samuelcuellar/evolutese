import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import type { DefaultValues, FieldValues, SubmitHandler, UseFormReturn } from "react-hook-form";
import type { DynamicViewSchema } from "../types";

interface UseFormSyncOptions<TFieldValues extends FieldValues> {
  schema?: DynamicViewSchema;
  data?: TFieldValues;
  onSubmit?: SubmitHandler<TFieldValues>;
  onChange?: (values: TFieldValues) => void;
  mode?: "onBlur" | "onChange" | "onSubmit";
}

export interface UseFormSyncResult<TFieldValues extends FieldValues> {
  formMethods: UseFormReturn<TFieldValues>;
  handleSubmit: ReturnType<UseFormReturn<TFieldValues>["handleSubmit"]>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function deepEqual(a: any, b: any): boolean {
  if (Object.is(a, b)) return true;

  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }

  if (isPlainObject(a) && isPlainObject(b)) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    for (const key of aKeys) {
      if (!deepEqual((a as Record<string, any>)[key], (b as Record<string, any>)[key])) {
        return false;
      }
    }
    return true;
  }

  return false;
}

export function useFormSync<TFieldValues extends FieldValues = FieldValues>(
  options: UseFormSyncOptions<TFieldValues>
): UseFormSyncResult<TFieldValues> {
  const { data, onSubmit, onChange, mode = "onBlur" } = options;

  const formMethods = useForm<TFieldValues>({
    mode,
    defaultValues: (data as DefaultValues<TFieldValues>) ?? ({} as DefaultValues<TFieldValues>),
  });

  const { reset, watch, handleSubmit, getValues } = formMethods;
  const lastDataRef = useRef<TFieldValues | undefined>(data);

  useEffect(() => {
    if (!data) return;
    const currentValues = getValues();
    if (deepEqual(data, currentValues)) {
      lastDataRef.current = data;
      return;
    }
    if (lastDataRef.current && deepEqual(data, lastDataRef.current)) {
      return;
    }
    reset(data);
    lastDataRef.current = data;
  }, [data, getValues, reset]);

  useEffect(() => {
    if (!onChange) return;
    const subscription = watch((values) => {
      onChange(values as TFieldValues);
    });
    return () => subscription.unsubscribe();
  }, [watch, onChange]);

  const submitHandler = handleSubmit(async (values) => {
    if (!onSubmit) return;
    await Promise.resolve(onSubmit(values));
  });

  return { formMethods, handleSubmit: submitHandler };
}
