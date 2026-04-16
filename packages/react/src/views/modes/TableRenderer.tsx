import { useEffect, useMemo } from "react";
import type { ViewDescriptor } from "../../types/view";

interface TableRendererProps {
  descriptor: ViewDescriptor;
  rows?: Array<Record<string, any>>;
  onEdit?: (row: Record<string, any>) => void;
  onChange?: (values: Record<string, any>) => void;
}

export function TableRenderer({ descriptor, rows, onChange, onEdit }: TableRendererProps) {
  const resolvedRows = useMemo(() => {
    if (rows && rows.length > 0) return rows;
    if (Array.isArray(descriptor.rows) && descriptor.rows.length > 0) {
      return descriptor.rows;
    }
    if (descriptor.values && Object.keys(descriptor.values).length > 0) {
      return [descriptor.values];
    }
    return [];
  }, [rows, descriptor.rows, descriptor.values]);

  const fields = useMemo(() => {
    if (resolvedRows.length === 0) return descriptor.fields || [];

    const firstRow = resolvedRows[0];
    const rowKeys = Object.keys(firstRow).filter(k => k !== '__v' && k !== 'items');

    // If we have row keys, use them to define the columns dynamically
    if (rowKeys.length > 0) {
      return rowKeys.map(key => {
        const existingField = (descriptor.fields || []).find(f => f.name === key);
        const autoLabel = key === '_id' ? 'ID' : key.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

        // If the existing label is too long (like a prompt/description "ISO 4217..."), prefer the auto-generated one
        let label = autoLabel;
        if (existingField && existingField.label && existingField.label.length < 25 && existingField.label !== existingField.name) {
          label = existingField.label;
        }

        return {
          name: key,
          label: label,
          type: typeof firstRow[key],
        } as any;
      });
    }

    return descriptor.fields || [];
  }, [resolvedRows, descriptor.fields]);


  useEffect(() => {
    if (onChange && resolvedRows[0]) {
      onChange(resolvedRows[0]);
    }
  }, [onChange, resolvedRows]);

  if (fields.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white/70 p-4 text-sm text-slate-500 dark:border-slate-700/60 dark:bg-slate-800/60 dark:text-slate-300">
        No fields available to render as a table.
      </div>
    );
  }

  if (resolvedRows.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white/70 p-4 text-sm text-slate-500 dark:border-slate-700/60 dark:bg-slate-800/60 dark:text-slate-300">
        No data rows provided for this table.
      </div>
    );
  }

  return (
    <div className="overflow-auto rounded-xl border border-slate-200 bg-white/80 shadow-sm dark:border-slate-700/60 dark:bg-slate-900/60">
      <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700/60">
        <thead className="bg-slate-50/80 dark:bg-slate-800/60">
          <tr>
            {fields.map((field: any) => (
              <th
                key={field.name}
                className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300"
              >
                {field.label ?? field.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white/60 dark:divide-slate-800/70 dark:bg-slate-900/40">
          {resolvedRows.map((row, rowIndex) => (
            <tr
              key={rowIndex}
              className={`hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${onEdit ? "cursor-pointer" : ""}`}
              onClick={() => {
                if (onEdit) onEdit(row);
              }}
            >
              {fields.map((field: any) => (
                <td key={field.name} className="px-4 py-3 text-slate-700 dark:text-slate-200">
                  {formatCell(row[field.name])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatCell(value: unknown) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.join(", ");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default TableRenderer;
