import { useCallback, useEffect, useRef, useState } from "react";
import { useActionInvoker } from "../hooks/useActionInvoker";

interface LookupFieldProps {
  actionId: string;
  value: any;
  onChange: (value: any) => void;
  placeholder?: string;
  labelKey?: string;
  valueKey?: string;
  disabled?: boolean;
}

interface LookupOption {
  [key: string]: any;
}

function extractLabel(option: LookupOption, labelKey?: string) {
  if (!option) return "";
  if (labelKey && option[labelKey] != null) {
    return option[labelKey];
  }
  if (typeof option === "string" || typeof option === "number") {
    return option;
  }
  if (option.label != null) return option.label;
  if (option.name != null) return option.name;
  return JSON.stringify(option);
}

export function LookupField({
  actionId,
  value,
  onChange,
  placeholder,
  labelKey,
  valueKey,
  disabled,
}: LookupFieldProps) {
  const { invoke, loading } = useActionInvoker();
  const [inputValue, setInputValue] = useState<string>(() => extractLabel(value as LookupOption, labelKey));
  const [options, setOptions] = useState<LookupOption[]>([]);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setInputValue(extractLabel(value as LookupOption, labelKey));
  }, [value, labelKey]);

  const runLookup = useCallback(
    (term: string) => {
      if (!term?.length) {
        setOptions([]);
        return;
      }
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
      debounceRef.current = setTimeout(async () => {
        try {
          const result = await invoke(actionId, { q: term });
          const normalized = Array.isArray(result?.results)
            ? result.results
            : Array.isArray(result)
            ? result
            : [];
          setOptions(normalized as LookupOption[]);
        } catch {
          setOptions([]);
        }
      }, 250);
    },
    [actionId, invoke]
  );

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const handleSelect = useCallback(
    (option: LookupOption) => {
      const nextValue = valueKey ? option?.[valueKey] ?? option : option;
      onChange(nextValue);
      setInputValue(extractLabel(option, labelKey));
      setOpen(false);
    },
    [labelKey, onChange, valueKey]
  );

  const dropdownVisible = open && options.length > 0;

  return (
    <div className="relative">
      <input
        type="text"
        value={inputValue ?? ""}
        placeholder={placeholder}
        disabled={disabled}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          const term = event.target.value;
          setInputValue(term);
          setOpen(true);
          runLookup(term);
        }}
        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-slate-900/40 disabled:cursor-not-allowed disabled:opacity-50"
      />
      {loading && (
        <span className="absolute inset-y-0 right-3 flex items-center text-xs text-slate-400">...</span>
      )}
      {dropdownVisible && (
        <div className="absolute z-20 mt-2 w-full rounded-2xl border border-slate-200 bg-white shadow-xl">
          <ul className="max-h-56 overflow-y-auto py-2 text-sm">
            {options.map((option, index) => (
              <li key={`${extractLabel(option, labelKey)}-${index}`}>
                <button
                  type="button"
                  onClick={() => handleSelect(option)}
                  className="flex w-full items-center px-4 py-2 text-left text-slate-700 hover:bg-slate-100"
                >
                  {extractLabel(option, labelKey)}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
