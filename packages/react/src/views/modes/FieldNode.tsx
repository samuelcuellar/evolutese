import { Node, mergeAttributes } from "@tiptap/core";
import type { ReactNodeViewProps } from "@tiptap/react";
import { NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import React, { useCallback } from "react";

export interface FieldNodeOptions {
  HTMLAttributes?: Record<string, any>;
  onFieldChange?: (name: string, value: string) => void;
}

const FieldNodeView = ({ node, updateAttributes, extension }: ReactNodeViewProps<HTMLElement>): React.ReactElement => {
  const fieldName = node.attrs.name as string;
  const value = node.textContent ?? "";
  const { HTMLAttributes = {}, onFieldChange } = extension.options as FieldNodeOptions;
  const reactAttrs: Record<string, any> = { ...(HTMLAttributes || {}) };
  if (reactAttrs.class) {
    reactAttrs.className = reactAttrs.class;
    delete reactAttrs.class;
  }

  const handleInput = useCallback(
    (event: React.FormEvent<HTMLSpanElement>) => {
      const next = event.currentTarget.innerText;
      if (next === value) return;
      updateAttributes({ value: next });
      if (onFieldChange) {
        const run = () => onFieldChange(fieldName, next);
        if (typeof queueMicrotask === "function") queueMicrotask(run);
        else Promise.resolve().then(run);
      }
    },
    [fieldName, onFieldChange, updateAttributes, value]
  );

  return (
    <NodeViewWrapper as="span" {...reactAttrs} data-field={fieldName} contentEditable suppressContentEditableWarning onInput={handleInput}>
      {value}
    </NodeViewWrapper>
  );
};

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    field: {
      updateField: (name: string, value: string) => ReturnType;
      setFieldValues: (model: Record<string, any>) => ReturnType;
    };
  }
}

const normalizeDomAttrs = (attrs: Record<string, any> = {}) => {
  if (attrs.className && !attrs.class) return { ...attrs, class: attrs.className };
  return attrs;
};

export const FieldNode = Node.create<FieldNodeOptions>({
  name: "field",
  group: "inline",
  inline: true,
  selectable: false,
  atom: false,
  addAttributes() {
    return { name: { default: "" }, value: { default: "" } };
  },
  parseHTML() {
    return [{ tag: "span[data-field]", getAttrs: (el) => ({ name: (el as HTMLElement).getAttribute("data-field") }) }];
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      "span",
      mergeAttributes(normalizeDomAttrs(this.options.HTMLAttributes), HTMLAttributes, {
        "data-field": node.attrs.name,
        contenteditable: "true",
      }),
      node.attrs.value != null ? String(node.attrs.value) : "",
    ];
  },
  addCommands() {
    return {
      updateField:
        (name, value) =>
          ({ state, dispatch }) => {
            let updated = false;
            state.doc.descendants((node, pos) => {
              if (node.type.name === this.name && node.attrs.name === name) {
                updated = true;
                if (dispatch) {
                  const from = pos + 1;
                  const to = pos + node.nodeSize - 1;
                  const tr = state.tr.insertText(value, from, to);
                  tr.setNodeMarkup(pos, undefined, { ...node.attrs, value });
                  dispatch(tr);
                }
                return false;
              }
              return undefined;
            });
            return updated;
          },
      setFieldValues:
        (model) =>
          ({ commands }) => {
            Object.entries(model).forEach(([key, val]) => {
              commands.updateField(key, val?.toString() ?? "");
            });
            return true;
          },
    };
  },
  addNodeView() {
    return ReactNodeViewRenderer(FieldNodeView as any);
  },
});
