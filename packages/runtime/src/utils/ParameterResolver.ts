import { ConnectorExecutionContext } from "../types/connector.types";

/**
 * ParameterResolver
 * 
 * Centralizes the logic for resolving dynamic parameters (e.g. $input variable)
 * and cleaning payload data before it reaches the connectors.
 */
export class ParameterResolver {

    /**
     * Resolves a string template with variables like ${input.foo} or ${step1.output}
     */
    resolveString(template: string, context: Record<string, any>): any {
        // Matches ${ variable } OR {{ variable }}
        const pattern = /(\$\{\s*([^}]+?)\s*\}|\{\{\s*([^}]+?)\s*\}\})/g;

        // Check for exact match first to preserve object types
        const exactMatch = template.match(/^(\$\{\s*([^}]+?)\s*\}|\{\{\s*([^}]+?)\s*\}\})$/);
        if (exactMatch) {
            const token = exactMatch[2] || exactMatch[3];
            return this.lookup(context, token.trim());
        }

        return template.replace(pattern, (_, _full, group1, group2) => {
            // group1 captures content of ${...} (if matched)
            // group2 captures content of {{...}} (if matched)
            // Note: In the regex above, 'group1' corresponds to the inner content of ${ }, and 'group2' to {{ }}.
            // Actually, the capturing groups are a bit explicit.
            // Let's simplify the regex for easier maintenance.

            const token = group1 || group2;
            if (!token) return ""; // Should not happen given regex

            const value = this.lookup(context, token.trim());
            if (value === undefined || value === null) return "";
            return typeof value === "object" ? JSON.stringify(value) : String(value);
        });
    }

    private lookup(source: Record<string, any>, path: string): any {
        return path.split(".").reduce<any>((acc, part) => {
            if (acc === undefined || acc === null) {
                return undefined;
            }
            if (typeof acc !== "object") {
                return undefined;
            }
            return (acc as Record<string, any>)[part];
        }, source);
    }

    /**
     * Resolves a value that might be a reference to context data
     */
    resolve<T>(value: any, context?: ConnectorExecutionContext): T {
        // Handle specific variable references
        if (value === "$input") {
            if (!context?.input) {
                // If context doesn't provide input, we can throw or return undefined based on strictness.
                // For now, adhering to previous behavior which threw an error if $input was requested but missing.
                throw new Error("Context input required for '$input' resolution");
            }
            return context.input as T;
        }

        // Future: Handle other variables like $user, $tenant, etc.

        return value as T;
    }

    /**
     * Deeply resolves parameters in an object
     */
    resolveObject(params: any, context?: ConnectorExecutionContext): any {
        if (params === null || params === undefined) return params;

        if (params === "$input") {
            return this.resolve(params, context);
        }

        if (typeof params === 'string') {
            return this.resolveString(params, context || {});
        }

        if (Array.isArray(params)) {
            return params.map(item => this.resolveObject(item, context));
        }

        if (typeof params === 'object') {
            const resolved: Record<string, any> = {};
            for (const [key, value] of Object.entries(params)) {
                resolved[key] = this.resolveObject(value, context);
            }
            return resolved;
        }

        return params;
    }

    /**
     * Prunes undefined, null, and empty strings from the object.
     * Also converts numeric strings to actual numbers if applicable.
     * Recursively removes empty nested objects.
     */
    prune(value: any): any {
        if (value === null || value === undefined) return undefined;

        if (typeof value === "string") {
            const trimmed = value.trim();
            if (!trimmed) return undefined;

            const numeric = Number(trimmed);
            if (!Number.isNaN(numeric) && trimmed === `${numeric}`) {
                return numeric;
            }
            return trimmed;
        }

        if (typeof value !== "object") {
            return value;
        }

        if (Array.isArray(value)) {
            const prunedArray = value.map(v => this.prune(v)).filter(v => v !== undefined);
            return prunedArray.length > 0 ? prunedArray : undefined;
        }

        // For objects, prune each value first, then filter out undefined entries
        const prunedEntries = Object.entries(value)
            .map<[string, any]>(([key, val]) => [key, this.prune(val)])
            .filter(([, val]) => val !== undefined);

        // If no entries remain after pruning, return undefined instead of {}
        if (prunedEntries.length === 0) {
            return undefined;
        }

        return prunedEntries.reduce<Record<string, any>>((acc, [key, val]) => {
            acc[key] = val;
            return acc;
        }, {});
    }
}

export const parameterResolver = new ParameterResolver();
