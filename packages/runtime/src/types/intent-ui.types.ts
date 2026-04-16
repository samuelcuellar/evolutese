export type IntentPreferredView = "form" | "table" | "detail" | "document" | "text" | "chart";

/**
 * UI metadata declarativa. No contiene código ejecutable.
 */
export interface IntentUI {
    view: IntentPreferredView;

    /** Form layout (si view=form o si querés definirlo igual) */
    form?: FormLayout;

    /** Table layout (si view=table o si querés definirlo igual) */
    table?: TableLayout;

    /** Detail layout (opcional, futuro) */
    detail?: DetailLayout;

    /** Versión de esquema de UI para migraciones futuras */
    uiVersion?: "1.0";
}

/** FORM */

export interface FormLayout {
    /** Arbol de layout */
    root: FormSectionNode;

    /** Overrides por field (label/widget/etc) sin tocar el árbol */
    fieldOverrides?: Record<string, FormFieldOverride>;
}

export type FormNode = FormSectionNode | FormGroupNode | FormFieldNode;

export interface FormSectionNode {
    type: "section";
    id: string;
    title?: string;
    description?: string;
    children: FormNode[];
}

export interface FormGroupNode {
    type: "group";
    id: string;
    title?: string;
    columns?: 1 | 2;
    children: FormFieldNode[];
}

export interface FormFieldNode {
    type: "field";
    id: string;

    /** JSON pointer o path estable al schema. Para MVP recomiendo path simple: "customer_email", "items[].subtotal", etc. */
    field: FieldPath;

    label?: string;
    helpText?: string;

    widget?: WidgetType;

    /** Reglas declarativas: visibilidad / requerido condicional */
    visibleIf?: RuleExpr;
    requiredIf?: RuleExpr;
    required?: boolean;

    /** Readonly en UI (no afecta schema) */
    readOnly?: boolean;
}

export type FieldPath = string;

/** Catálogo controlado de widgets */
export type WidgetType =
    | "text"
    | "textarea"
    | "email"
    | "number"
    | "money"
    | "select"
    | "array"
    | "table"
    | "date"
    | "datetime"
    | "checkbox"
    | "radio"
    | "password";

/** Overrides por field para no reescribir nodos */
export interface FormFieldOverride {
    label?: string;
    helpText?: string;
    widget?: WidgetType;
    readOnly?: boolean;
}

/** RULES (declarativas, sin JS) */

export type RuleExpr =
    | RulePredicate
    | { op: "and"; args: RuleExpr[] }
    | { op: "or"; args: RuleExpr[] }
    | { op: "not"; arg: RuleExpr };

export interface RulePredicate {
    op: "==" | "!=" | ">" | ">=" | "<" | "<=" | "in" | "exists";
    field: FieldPath;
    value?: string | number | boolean | null | string[] | number[];
}

/** TABLE */

export interface TableLayout {
    columns: TableColumn[];
    defaultSort?: { field: FieldPath; direction: "asc" | "desc" };
    pageSize?: number;
}

export interface TableColumn {
    id: string;
    field: FieldPath;
    label?: string;
    visible?: boolean;
    format?: "currency" | "date" | "number" | "text";
    width?: "sm" | "md" | "lg";
}

/** DETAIL (futuro, mínimo) */
export interface DetailLayout {
    root: FormSectionNode; // reutiliza el mismo árbol
}
