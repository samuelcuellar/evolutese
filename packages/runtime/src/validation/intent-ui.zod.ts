import { z } from "zod";

const FieldPathZ = z.string().min(1);

export const WidgetTypeZ = z.enum([
    "text", "textarea", "email", "number", "money", "select", "array", "table", "date"
]);

export const RulePredicateZ = z.object({
    op: z.enum(["==", "!=", ">", ">=", "<", "<=", "in", "exists"]),
    field: FieldPathZ,
    value: z.union([
        z.string(),
        z.number(),
        z.boolean(),
        z.null(),
        z.array(z.string()),
        z.array(z.number())
    ]).optional(),
});

export const RuleExprZ: z.ZodType<any> = z.lazy(() =>
    z.union([
        RulePredicateZ,
        z.object({ op: z.literal("and"), args: z.array(RuleExprZ).min(1) }),
        z.object({ op: z.literal("or"), args: z.array(RuleExprZ).min(1) }),
        z.object({ op: z.literal("not"), arg: RuleExprZ }),
    ])
);

export const FormFieldNodeZ = z.object({
    type: z.literal("field"),
    id: z.string().min(1),
    field: FieldPathZ,
    label: z.string().min(1).optional(),
    helpText: z.string().optional(),
    widget: WidgetTypeZ.optional(),
    visibleIf: RuleExprZ.optional(),
    requiredIf: RuleExprZ.optional(),
    readOnly: z.boolean().optional(),
});

export const FormGroupNodeZ = z.object({
    type: z.literal("group"),
    id: z.string().min(1),
    title: z.string().optional(),
    columns: z.union([z.literal(1), z.literal(2)]).optional(),
    children: z.array(FormFieldNodeZ).default([]),
});

export const FormSectionNodeZ: z.ZodType<any> = z.lazy(() =>
    z.object({
        type: z.literal("section"),
        id: z.string().min(1),
        title: z.string().optional(),
        description: z.string().optional(),
        children: z.array(z.union([FormSectionNodeZ, FormGroupNodeZ, FormFieldNodeZ])).default([]),
    })
);

export const FormLayoutZ = z.object({
    root: FormSectionNodeZ,
    fieldOverrides: z.record(z.object({
        label: z.string().min(1).optional(),
        helpText: z.string().optional(),
        widget: WidgetTypeZ.optional(),
        readOnly: z.boolean().optional(),
    })).optional(),
});

export const TableColumnZ = z.object({
    id: z.string().min(1),
    field: FieldPathZ,
    label: z.string().optional(),
    visible: z.boolean().optional(),
    format: z.enum(["currency", "date", "number", "text"]).optional(),
    width: z.enum(["sm", "md", "lg"]).optional(),
});

export const TableLayoutZ = z.object({
    columns: z.array(TableColumnZ),
    defaultSort: z.object({
        field: FieldPathZ,
        direction: z.enum(["asc", "desc"]),
    }).optional(),
    pageSize: z.number().int().min(1).max(500).optional(),
});

export const IntentUIZ = z.object({
    view: z.enum(["form", "table", "detail"]),
    form: FormLayoutZ.optional(),
    table: TableLayoutZ.optional(),
    detail: z.object({ root: FormSectionNodeZ }).optional(),
    uiVersion: z.literal("1.0").optional(),
});
