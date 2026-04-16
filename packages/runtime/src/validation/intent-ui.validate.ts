import type { IntentUI } from "../types/intent-ui.types";

export interface UISemanticIssue {
    code:
    | "FIELD_NOT_IN_SCHEMA"
    | "DUPLICATE_FIELD"
    | "INVALID_RULE_FIELD"
    | "MISSING_LAYOUT_FOR_VIEW";
    message: string;
    path?: string; // path dentro del UI doc
}

export function validateIntentUIAgainstSchema(args: {
    ui: IntentUI;
    jsonSchema: any; // tu JSONSchema type si ya existe
}): UISemanticIssue[] {
    const issues: UISemanticIssue[] = [];

    const { ui, jsonSchema } = args;

    // 1) view requires corresponding layout
    if (ui.view === "form" && !ui.form) {
        issues.push({
            code: "MISSING_LAYOUT_FOR_VIEW",
            message: `ui.view=form requiere ui.form`,
            path: "ui.form",
        });
    }
    if (ui.view === "table" && !ui.table) {
        issues.push({
            code: "MISSING_LAYOUT_FOR_VIEW",
            message: `ui.view=table requiere ui.table`,
            path: "ui.table",
        });
    }

    // 2) Collect fields from layout
    const fields: string[] = [];
    const ruleFields: string[] = [];

    const walkForm = (node: any, nodePath: string) => {
        if (!node) return;
        if (node.type === "field") {
            fields.push(node.field);
            collectRuleFields(node.visibleIf);
            collectRuleFields(node.requiredIf);
        }
        if (Array.isArray(node.children)) {
            node.children.forEach((c: any, i: number) => walkForm(c, `${nodePath}.children[${i}]`));
        }
    };

    const collectRuleFields = (expr: any) => {
        if (!expr) return;
        if (expr.field) ruleFields.push(expr.field);
        if (expr.args) expr.args.forEach(collectRuleFields);
        if (expr.arg) collectRuleFields(expr.arg);
    };

    if (ui.form?.root) walkForm(ui.form.root, "ui.form.root");
    if (ui.table?.columns) {
        ui.table.columns.forEach(c => fields.push(c.field));
        if (ui.table.defaultSort?.field) fields.push(ui.table.defaultSort.field);
    }

    // 3) Duplicates (decisión: permitir duplicados o no)
    // Recomendación: permitir duplicados SOLO si es intencional (e.g. summary)
    // Para MVP: marcarlos como warning.
    const seen = new Set<string>();
    for (const f of fields) {
        if (seen.has(f)) {
            issues.push({
                code: "DUPLICATE_FIELD",
                message: `Field '${f}' aparece múltiples veces en el layout`,
            });
        } else {
            seen.add(f);
        }
    }

    // 4) Schema existence check (MVP: fields top-level; luego JSON pointer)
    // const schemaProps = jsonSchema?.properties ?? {};
    const existsInSchema = (fieldPath: string) => {
        // MVP: soporta "a" y "a.b" para objects
        const parts = fieldPath.replace(/\[\]/g, "").split(".");
        let cur: any = jsonSchema;
        for (const p of parts) {
            const props = cur?.properties;
            if (!props || !props[p]) return false;
            cur = props[p];
        }
        return true;
    };

    for (const f of seen) {
        if (!existsInSchema(f)) {
            issues.push({
                code: "FIELD_NOT_IN_SCHEMA",
                message: `Field '${f}' no existe en el JSON Schema`,
            });
        }
    }

    for (const rf of ruleFields) {
        if (!existsInSchema(rf)) {
            issues.push({
                code: "INVALID_RULE_FIELD",
                message: `Rule field '${rf}' no existe en el JSON Schema`,
            });
        }
    }

    return issues;
}
