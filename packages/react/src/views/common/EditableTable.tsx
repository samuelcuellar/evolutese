import { useMemo } from "react";
import { flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";
import type { UseFieldArrayReturn, UseFormReturn } from "react-hook-form";
import type { DynamicFieldSchema } from "../types";
import { FieldRenderer } from "./FieldRenderer";

interface EditableTableProps {
  name: string;
  field: DynamicFieldSchema;
  formMethods: UseFormReturn<any>;
  fieldArray: UseFieldArrayReturn<any, string, "id">;
}

function normalizeRowFields(field: DynamicFieldSchema): DynamicFieldSchema[] {
  if (Array.isArray(field.items)) {
    return field.items;
  }
  if (field.items && (field.items as DynamicFieldSchema).fields) {
    return ((field.items as DynamicFieldSchema).fields as DynamicFieldSchema[]) || [];
  }
  if (field.items && !Array.isArray(field.items)) {
    return [field.items as DynamicFieldSchema];
  }
  return field.fields || [];
}

function buildDefaultRow(fields: DynamicFieldSchema[]) {
  return fields.reduce<Record<string, any>>((acc, column) => {
    switch (column.type) {
      case "number":
        acc[column.name] = 0;
        break;
      case "boolean":
        acc[column.name] = false;
        break;
      default:
        acc[column.name] = "";
    }
    return acc;
  }, {});
}

export function EditableTable({ name, field, formMethods, fieldArray }: EditableTableProps) {
  const rowFields = useMemo(() => normalizeRowFields(field), [field]);
  const { fields, append, remove } = fieldArray;

  const columns = useMemo<ColumnDef<any>[]>(() => {
    const coreColumns = rowFields.map<ColumnDef<any>>((columnField) => ({
      id: columnField.name,
      header: columnField.label ?? columnField.name,
      cell: ({ row }) => (
        <FieldRenderer
          key={`${row.id}-${columnField.name}`}
          field={columnField}
          formMethods={formMethods}
          path={`${name}.${row.index}.${columnField.name}`}
          layout="table"
          hideLabel
        />
      ),
    }));

    return [
      ...coreColumns,
      {
        id: "__actions",
        header: "",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => remove(row.index)}
            className="text-sm font-medium text-rose-600 hover:underline"
          >
            Remove
          </button>
        ),
      },
    ];
  }, [formMethods, name, remove, rowFields]);

  const table = useReactTable({
    data: fields,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div className="space-y-3 rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-800">{field.label ?? field.name}</h3>
          {field.description && <p className="text-sm text-slate-500">{field.description}</p>}
        </div>
        <button
          type="button"
          onClick={() => append(buildDefaultRow(rowFields))}
          className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow"
        >
          Add line
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="text-left text-xs uppercase text-slate-500">
                {headerGroup.headers.map((header) => (
                  <th key={header.id} className="px-3 py-2">
                    {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-t border-slate-100">
                {row.getVisibleCells().map((cell) => (
                  <td key={cell.id} className="px-3 py-3 align-top">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
