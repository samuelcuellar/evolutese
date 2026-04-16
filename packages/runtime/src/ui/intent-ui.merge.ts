import type { IntentUI, FormLayout } from "../types/intent-ui.types";

export function buildDefaultFormLayoutFromSchema(schema: any): FormLayout {
    const props = schema?.properties ?? {};
    const fields = Object.keys(props);

    return {
        root: {
            type: "section",
            id: "root",
            title: schema?.title ?? "Form",
            children: [
                {
                    type: "group",
                    id: "main",
                    columns: 2,
                    children: fields.map((f) => ({
                        type: "field",
                        id: `field_${f}`,
                        field: f,
                    })),
                },
            ],
        },
    };
}

export function resolveIntentUI(args: {
    ui?: IntentUI;
    preferredView?: "form" | "table" | "detail" | "document" | "text" | "chart";
    inputSchema?: any;
}): IntentUI {
    const view = args.ui?.view ?? args.preferredView ?? "form";

    if (view === "form") {
        return {
            uiVersion: "1.0",
            view,
            form: args.ui?.form ?? (args.inputSchema ? buildDefaultFormLayoutFromSchema(args.inputSchema) : undefined),
            table: args.ui?.table,
            detail: args.ui?.detail,
        };
    }

    return {
        uiVersion: "1.0",
        view,
        form: args.ui?.form,
        table: args.ui?.table,
        detail: args.ui?.detail,
    };
}

export function generateSchemaFromLayout(layout: FormLayout): any {
    const properties: Record<string, any> = {};
    const required: string[] = [];

    function traverse(node: any) {
        if (node.type === 'field' && node.field) {
            // Infer type from widget or default to string
            let type = 'string';
            if (node.widget === 'number') type = 'number';
            if (node.widget === 'boolean') type = 'boolean';

            properties[node.field] = {
                type,
                description: node.label || node.field
            };

            if (node.required) {
                required.push(node.field);
            }
        }

        if (node.children && Array.isArray(node.children)) {
            node.children.forEach(traverse);
        }
    }

    if (layout.root) {
        traverse(layout.root);
    }

    return {
        type: "object",
        properties,
        required: required.length > 0 ? required : undefined
    };
}
