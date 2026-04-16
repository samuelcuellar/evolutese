import { validateIntentUIAgainstSchema } from "../intent-ui.validate";
import { IntentUI } from "../../types/intent-ui.types";

describe("validateIntentUIAgainstSchema", () => {
    const baseSchema = {
        properties: {
            customer_name: { type: "string" },
            email: { type: "string" },
        },
    };

    it("should report missing layout for view=form", () => {
        const ui: IntentUI = {
            view: "form",
        };

        const issues = validateIntentUIAgainstSchema({ ui, jsonSchema: baseSchema });
        expect(issues).toContainEqual(
            expect.objectContaining({ code: "MISSING_LAYOUT_FOR_VIEW", path: "ui.form" })
        );
    });

    it("should report invalid fields not in schema", () => {
        const ui: IntentUI = {
            view: "form",
            form: {
                root: {
                    type: "section",
                    id: "s1",
                    children: [
                        { type: "field", id: "f1", field: "wrong_field" }
                    ]
                }
            }
        };

        const issues = validateIntentUIAgainstSchema({ ui, jsonSchema: baseSchema });
        expect(issues).toContainEqual(
            expect.objectContaining({ code: "FIELD_NOT_IN_SCHEMA", message: expect.stringContaining("wrong_field") })
        );
    });

    it("should report invalid rule fields", () => {
        const ui: IntentUI = {
            view: "form",
            form: {
                root: {
                    type: "section",
                    id: "s1",
                    children: [
                        {
                            type: "field",
                            id: "f1",
                            field: "customer_name",
                            visibleIf: { op: "==", field: "ghost_field", value: "x" }
                        }
                    ]
                }
            }
        };

        const issues = validateIntentUIAgainstSchema({ ui, jsonSchema: baseSchema });
        expect(issues).toContainEqual(
            expect.objectContaining({ code: "INVALID_RULE_FIELD", message: expect.stringContaining("ghost_field") })
        );
    });

    it("should warn on duplicate fields", () => {
        const ui: IntentUI = {
            view: "form",
            form: {
                root: {
                    type: "section",
                    id: "s1",
                    children: [
                        { type: "field", id: "f1", field: "email" },
                        { type: "field", id: "f2", field: "email" }
                    ]
                }
            }
        };

        const issues = validateIntentUIAgainstSchema({ ui, jsonSchema: baseSchema });
        expect(issues).toContainEqual(
            expect.objectContaining({ code: "DUPLICATE_FIELD", message: expect.stringContaining("email") })
        );
    });

    it("should pass for valid layout", () => {
        const ui: IntentUI = {
            view: "form",
            form: {
                root: {
                    type: "section",
                    id: "s1",
                    children: [
                        { type: "field", id: "f1", field: "customer_name" },
                        {
                            type: "field",
                            id: "f2",
                            field: "email",
                            visibleIf: { op: "==", field: "customer_name", value: "exists" }
                        }
                    ]
                }
            }
        };

        const issues = validateIntentUIAgainstSchema({ ui, jsonSchema: baseSchema });
        expect(issues).toHaveLength(0);
    });
});
