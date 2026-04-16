
import { useEffect, useMemo } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import type { ViewDescriptor } from "../../types/view";

interface DocumentRendererProps {
  descriptor: ViewDescriptor;
  values?: Record<string, any>;
}

// --- UI Schema Definitions ---

type UIBlock = UISection | UIKeyValue | UITable;

interface UISection {
  type: "section";
  title?: string;
  children: UIBlock[];
}

interface UIKeyValue {
  type: "key_value";
  title?: string;
  items: Array<{ label: string; value: string }>;
}

interface UITable {
  type: "table";
  title?: string;
  columns: string[];
  rows: string[][];
}

interface UISchema {
  kind: "view";
  blocks: UIBlock[];
}

function isUISchema(obj: any): obj is UISchema {
  return obj && obj.kind === "view" && Array.isArray(obj.blocks);
}

// --- Renderers ---

function RenderBlock({ block }: { block: UIBlock }) {
  if (block.type === "section") {
    return (
      <div className="mb-6">
        {block.title && <h3 className="text-lg font-semibold mb-3 text-slate-800 dark:text-slate-200">{block.title}</h3>}
        <div className="space-y-4">
          {block.children.map((child, idx) => (
            <RenderBlock key={idx} block={child} />
          ))}
        </div>
      </div>
    );
  }

  if (block.type === "key_value") {
    return (
      <div className="mb-4">
        {block.title && <h4 className="text-sm font-medium text-slate-500 mb-2 uppercase tracking-wide">{block.title}</h4>}
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {block.items.map((item, idx) => (
            <div key={idx} className="flex justify-between sm:block border-b border-slate-100 dark:border-slate-800 pb-1 sm:pb-0 sm:border-0">
              <dt className="text-slate-500 dark:text-slate-400">{item.label}</dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100 text-right sm:text-left">{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
  }

  if (block.type === "table") {
    return (
      <div className="mb-6 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
        {block.title && <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-2 border-b border-slate-200 dark:border-slate-700 font-medium text-sm">{block.title}</div>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400 font-medium border-b border-slate-200 dark:border-slate-700">
              <tr>
                {block.columns.map((col, idx) => (
                  <th key={idx} className="px-4 py-2 whitespace-nowrap">{col}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {block.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2 text-slate-700 dark:text-slate-300">{cell}</td>
                  ))}
                </tr>
              ))}
              {block.rows.length === 0 && (
                <tr>
                  <td colSpan={block.columns.length} className="px-4 py-4 text-center text-slate-400 italic">No items</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return null;
}

export default function DocumentRenderer({ descriptor, values }: DocumentRendererProps) {
  // 0. Check for structured UI preview (explicitly passed from LLM)
  const uiPreview = values?.ui;

  // 1. If no explicit UI preview, try to generate one from descriptor metadata (x-ui-*)
  const generatedUi = useMemo(() => {
    if (isUISchema(uiPreview)) return null;

    const fields = descriptor.fields || [];
    if (fields.length === 0) return null;

    // If there's no UI metadata, we'll just group everything under "Details"
    const blocks: UIBlock[] = [];

    // Group fields by section
    const sections: Record<string, typeof fields> = {};
    fields.forEach(f => {
      if (f.section) {
        if (!sections[f.section]) sections[f.section] = [];
        sections[f.section].push(f);
      } else {
        if (!sections["Details"]) sections["Details"] = [];
        sections["Details"].push(f);
      }
    });

    // Process each section
    const sortedSections = Object.entries(sections).sort((a, b) => {
      const minA = Math.min(...a[1].map(f => f.order ?? 999));
      const minB = Math.min(...b[1].map(f => f.order ?? 999));
      return minA - minB;
    });

    sortedSections.forEach(([sectionTitle, sectionFields]) => {
      // Sort fields in section
      const sorted = [...sectionFields].sort((a, b) => (a.order ?? 99) - (b.order ?? 99));

      // Add a section break if there are multiple sections or if it's named
      blocks.push({ type: "section", title: sectionTitle, children: [] });
      const currentSection = blocks[blocks.length - 1] as UISection;

      let currentKeyValue: UIKeyValue | null = null;

      sorted.forEach(f => {
        const val = (values || descriptor.values || {})[f.name];
        if (val === undefined || val === null || (Array.isArray(val) && val.length === 0)) return;

        if (f.type === "array" && Array.isArray(val)) {
          // Close current key_value block
          currentKeyValue = null;

          // Determine columns from first item
          const firstItem = val[0];
          if (firstItem && typeof firstItem === "object") {
            const columns = Object.keys(firstItem);
            currentSection.children.push({
              type: "table",
              title: f.label !== sectionTitle ? f.label : undefined,
              columns: columns.map(c => c.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')),
              rows: val.map(item => columns.map(c => String(item[c] ?? "")))
            });
          }
        } else if (f.type === "object" && typeof val === "object" && val !== null) {
          // Flatten object fields
          const nestedFields = f.fields || [];
          if (nestedFields.length > 0) {
            nestedFields.forEach((nf) => {
              const nval = val[nf.name];
              if (nval !== undefined && nval !== null) {
                if (!currentKeyValue) {
                  currentKeyValue = { type: "key_value", items: [] };
                  currentSection.children.push(currentKeyValue);
                }
                currentKeyValue.items.push({
                  label: `${f.label} (${nf.label || nf.name})`,
                  value: String(nval),
                });
              }
            });
          } else {
            Object.entries(val).forEach(([k, v]) => {
              if (v !== undefined && v !== null) {
                if (!currentKeyValue) {
                  currentKeyValue = { type: "key_value", items: [] };
                  currentSection.children.push(currentKeyValue);
                }
                currentKeyValue.items.push({
                  label: `${f.label} (${k})`,
                  value: String(v),
                });
              }
            });
          }
        } else {
          // Standard field
          if (!currentKeyValue) {
            currentKeyValue = { type: "key_value", items: [] };
            currentSection.children.push(currentKeyValue);
          }
          currentKeyValue.items.push({
            label: f.label,
            value: String(val)
          });
        }
      });

      // Cleanup: remove empty sections
      if (currentSection.children.length === 0) {
        blocks.pop();
      }
    });

    return blocks.length > 0 ? { kind: "view" as const, blocks } : null;
  }, [descriptor, values, uiPreview]);

  const effectiveUi = isUISchema(uiPreview) ? uiPreview : generatedUi;

  // 2. Fallback: Resolve content: explicit content OR generated from fields
  // IMPORTANT: this useMemo must live BEFORE any early return to satisfy Rules of Hooks.
  const content = useMemo(() => {
    if (descriptor.content) return descriptor.content;

    // Generate simple document structure from fields if no rich content provided
    let html = ``;
    if (descriptor.description) {
      html += `<p><em>${descriptor.description}</em></p>`;
    }
    html += "<hr/>";

    // Data Sections
    const data = values || descriptor.values || {};
    const fields = descriptor.fields || [];

    fields.forEach((field) => {
      const val = data[field.name];
      if (val !== undefined && val !== null && val !== "") {
        html += `<h3>${field.label}</h3>`;
        if (typeof val === 'object') {
          html += `<pre><code>${JSON.stringify(val, null, 2)}</code></pre>`;
        } else {
          html += `<p>${String(val)}</p>`;
        }
      }
    });

    return html;
  }, [descriptor, values]);

  const editor = useEditor({
    editable: false, // READ ONLY
    extensions: [StarterKit],
    content: content,
    editorProps: {
      attributes: {
        class: "prose prose-slate max-w-none dark:prose-invert",
      },
    },
  });

  useEffect(() => {
    if (editor && content) {
      editor.commands.setContent(content);
    }
  }, [editor, content]);

  if (effectiveUi) {
    return (
      <div className="mx-auto w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700/60 dark:bg-slate-900">
        <div className="print:block space-y-6">
          {/* Header (Doc Title) removed to avoid duplication in DynamicViewSlot */}
          {descriptor.description && (
            <div className="border-b border-slate-200 dark:border-slate-700 pb-6 mb-8 text-center">
              <p className="mt-2 text-slate-500 dark:text-slate-400">{descriptor.description}</p>
            </div>
          )}

          {/* Blocks */}
          {effectiveUi.blocks.map((block, idx) => (
            <RenderBlock key={idx} block={block} />
          ))}
        </div>
      </div>
    );
  }

  if (!editor) return null;

  return (
    <div className="mx-auto w-full max-w-none rounded-xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-700/60 dark:bg-slate-900">
      <div className="print:block">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
