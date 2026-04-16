

/**
 * ValidationEngine - Pure validation module for Evolutese Core Runtime
 * 
 * This module is responsible ONLY for:
 * - Syntactic validation (JSON Schema-like)
 * - Semantic validation (cross-field rules)
 * - Detecting missing fields and type mismatches
 * - Producing normalized payload with type coercion
 * 
 * STRICT RULES:
 * - NO side effects (pure functions only)
 * - NO mutations of input payload
 * - NO connector calls, state updates, or logging
 * - NO negotiation logic or user interaction
 * - Returns ValidationResult with errors, never throws for validation failures
 */

/**
 * Schema definition for field validation (JSON Schema-like)
 */
export interface FieldSchema {
  type?: 'string' | 'number' | 'boolean' | 'object' | 'array' | 'date';
  required?: boolean;
  enum?: unknown[];
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: 'email' | 'date' | 'datetime' | 'url';
  items?: FieldSchema; // For array validation
  properties?: Record<string, FieldSchema>; // For object validation
  description?: string;
}

/**
 * Complete schema definition for payload validation
 */
export interface SchemaDefinition {
  type?: 'object';
  required?: string[];
  properties?: Record<string, FieldSchema>;
  additionalProperties?: boolean;
}

/**
 * Cross-field validation rule
 */
export interface ValidationRule {
  rule: string; // Expression like "gross_total == net_total + tax_total"
  message?: string; // Optional message identifier
  targetField?: string; // If rule targets a specific field
}

/**
 * Collection of validation rules
 */
export interface ValidationRules {
  crossFieldRules?: ValidationRule[];
}

/**
 * Result of validation process
 */
export interface ValidationResult {
  /** List of required fields that are missing */
  missingFields: string[];
  /** Field-specific validation errors */
  fieldErrors: Record<string, string[]>;
  /** Cross-field validation errors */
  crossErrors: string[];
  /** Deep-cloned and normalized payload with type coercion */
  normalizedPayload: Record<string, unknown>;
}

/**
 * Safe expression evaluator for semantic rules
 * Supports basic math, comparisons, and field access without eval()
 */
class ExpressionEvaluator {
  private payload: Record<string, unknown>;

  constructor(payload: Record<string, unknown>) {
    this.payload = payload;
  }

  /**
   * Evaluates a safe expression against the payload
   * Supports: +, -, *, /, %, ==, !=, <, >, <=, >=, &&, ||
   * Field access: field_name, nested.field, array.length
   */
  evaluate(expression: string): boolean {
    try {
      // Tokenize the expression
      const tokens = this.tokenize(expression);

      // Parse and evaluate
      const result = this.parseExpression(tokens);

      return Boolean(result);
    } catch (error) {
      // If expression evaluation fails, consider rule as failed
      return false;
    }
  }

  private tokenize(expression: string): string[] {
    // Simple tokenizer for mathematical and comparison expressions
    const tokenRegex = /(\w+(?:\.\w+)*(?:\.length)?|\d+(?:\.\d+)?|==|!=|<=|>=|&&|\|\||[+\-*/%<>()=])/g;
    return expression.match(tokenRegex) || [];
  }

  private parseExpression(tokens: string[]): unknown {
    let index = 0;

    const parseOr = (): unknown => {
      let left = parseAnd();

      while (index < tokens.length && tokens[index] === '||') {
        index++; // consume ||
        const right = parseAnd();
        left = left || right;
      }

      return left;
    };

    const parseAnd = (): unknown => {
      let left = parseEquality();

      while (index < tokens.length && tokens[index] === '&&') {
        index++; // consume &&
        const right = parseEquality();
        left = left && right;
      }

      return left;
    };

    const parseEquality = (): unknown => {
      let left = parseComparison();

      while (index < tokens.length && ['==', '!='].includes(tokens[index])) {
        const operator = tokens[index];
        index++; // consume operator
        const right = parseComparison();

        if (operator === '==') {
          left = (left as any) == (right as any);
        } else if (operator === '!=') {
          left = (left as any) != (right as any);
        }
      }

      return left;
    };

    const parseComparison = (): unknown => {
      let left = parseAddition();

      while (index < tokens.length && ['<', '>', '<=', '>='].includes(tokens[index])) {
        const operator = tokens[index];
        index++; // consume operator
        const right = parseAddition();

        switch (operator) {
          case '<': left = (left as number) < (right as number); break;
          case '>': left = (left as number) > (right as number); break;
          case '<=': left = (left as number) <= (right as number); break;
          case '>=': left = (left as number) >= (right as number); break;
        }
      }

      return left;
    };

    const parseAddition = (): unknown => {
      let left = parseMultiplication();

      while (index < tokens.length && ['+', '-'].includes(tokens[index])) {
        const operator = tokens[index];
        index++; // consume operator
        const right = parseMultiplication();

        if (operator === '+') {
          left = (left as number) + (right as number);
        } else if (operator === '-') {
          left = (left as number) - (right as number);
        }
      }

      return left;
    };

    const parseMultiplication = (): unknown => {
      let left = parsePrimary();

      while (index < tokens.length && ['*', '/', '%'].includes(tokens[index])) {
        const operator = tokens[index];
        index++; // consume operator
        const right = parsePrimary();

        switch (operator) {
          case '*': left = (left as number) * (right as number); break;
          case '/': left = (left as number) / (right as number); break;
          case '%': left = (left as number) % (right as number); break;
        }
      }

      return left;
    };

    const parsePrimary = (): unknown => {
      if (index >= tokens.length) {
        throw new Error('Unexpected end of expression');
      }

      const token = tokens[index];

      // Handle parentheses
      if (token === '(') {
        index++; // consume (
        const result = parseOr();
        if (index >= tokens.length || tokens[index] !== ')') {
          throw new Error('Missing closing parenthesis');
        }
        index++; // consume )
        return result;
      }

      // Handle numbers
      if (/^\d+(\.\d+)?$/.test(token)) {
        index++;
        return parseFloat(token);
      }

      // Handle field access
      if (/^\w+/.test(token)) {
        index++;
        return this.getFieldValue(token);
      }

      throw new Error(`Unexpected token: ${token}`);
    };

    return parseOr();
  }

  private getFieldValue(fieldPath: string): unknown {
    const parts = fieldPath.split('.');
    let current: unknown = this.payload;

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];

      if (part === 'length' && Array.isArray(current)) {
        return current.length;
      }

      if (current == null || typeof current !== 'object') {
        return undefined;
      }

      current = (current as Record<string, unknown>)[part];
    }

    return current;
  }
}

/**
 * ValidationEngine - Pure validation logic
 */
export class ValidationEngine {
  /**
   * Validates payload against JSON Schema-like definition
   */
  validateSchema(schema: SchemaDefinition, payload: Record<string, unknown>): ValidationResult {
    const result: ValidationResult = {
      missingFields: [],
      fieldErrors: {},
      crossErrors: [],
      normalizedPayload: this.deepClone(payload)
    };

    if (!schema || !schema.properties) {
      return result;
    }

    // Check required fields
    const required = new Set(schema.required || []);
    for (const fieldName of required) {
      if (!this.isValueProvided(payload?.[fieldName])) {
        result.missingFields.push(fieldName);
      }
    }

    // Validate each field in schema
    for (const [fieldName, fieldSchema] of Object.entries(schema.properties)) {
      const value = payload?.[fieldName];
      const fieldResult = this.validateField(fieldName, value, fieldSchema);

      // Merge field errors
      if (fieldResult.errors.length > 0) {
        result.fieldErrors[fieldName] = fieldResult.errors;
      }

      // Apply normalized value
      if (fieldResult.normalizedValue !== undefined) {
        result.normalizedPayload[fieldName] = fieldResult.normalizedValue;
      }
    }

    return result;
  }

  /**
   * Validates semantic cross-field rules
   */
  validateSemanticRules(rules: ValidationRules | undefined, payload: Record<string, unknown>): ValidationResult {
    const result: ValidationResult = {
      missingFields: [],
      fieldErrors: {},
      crossErrors: [],
      normalizedPayload: this.deepClone(payload)
    };

    if (!rules?.crossFieldRules) {
      return result;
    }

    const evaluator = new ExpressionEvaluator(payload);

    for (const rule of rules.crossFieldRules) {
      try {
        const isValid = evaluator.evaluate(rule.rule);

        if (!isValid) {
          if (rule.targetField) {
            // Rule targets a specific field
            if (!result.fieldErrors[rule.targetField]) {
              result.fieldErrors[rule.targetField] = [];
            }
            result.fieldErrors[rule.targetField].push(rule.message || rule.rule);
          } else {
            // Cross-field rule
            result.crossErrors.push(rule.message || rule.rule);
          }
        }
      } catch (error) {
        // If rule evaluation fails, treat as cross-field error
        result.crossErrors.push(rule.message || rule.rule);
      }
    }

    return result;
  }

  /**
   * Main validation method that orchestrates schema and semantic validation
   */
  validate(schema: SchemaDefinition, rules: ValidationRules | undefined, payload: Record<string, unknown>): ValidationResult {
    // Validate schema first
    const schemaResult = this.validateSchema(schema, payload);

    // Validate semantic rules using normalized payload
    const rulesResult = this.validateSemanticRules(rules, schemaResult.normalizedPayload);

    // Merge results
    return {
      missingFields: [...schemaResult.missingFields],
      fieldErrors: { ...schemaResult.fieldErrors, ...rulesResult.fieldErrors },
      crossErrors: [...schemaResult.crossErrors, ...rulesResult.crossErrors],
      normalizedPayload: schemaResult.normalizedPayload // Schema normalization takes precedence
    };
  }

  /**
   * Validates a single field against its schema
   */
  private validateField(fieldName: string, value: unknown, schema: FieldSchema): { errors: string[]; normalizedValue?: unknown } {
    const errors: string[] = [];
    let normalizedValue = value;

    // Skip validation if value is not provided and not required
    if (!this.isValueProvided(value)) {
      if (schema.required) {
        errors.push('required');
      }
      return { errors };
    }

    // Type validation and coercion
    if (schema.type) {
      const typeResult = this.validateAndCoerceType(value, schema.type);
      if (typeResult.error) {
        errors.push(typeResult.error);
      } else if (typeResult.normalizedValue !== undefined) {
        normalizedValue = typeResult.normalizedValue;
      }
    }

    // Enum validation
    if (schema.enum && !schema.enum.includes(normalizedValue)) {
      errors.push('enum');
    }

    // String validations
    if (schema.type === 'string' && typeof normalizedValue === 'string') {
      if (schema.minLength !== undefined && normalizedValue.length < schema.minLength) {
        errors.push('minLength');
      }
      if (schema.maxLength !== undefined && normalizedValue.length > schema.maxLength) {
        errors.push('maxLength');
      }
      if (schema.pattern && !new RegExp(schema.pattern).test(normalizedValue)) {
        errors.push('pattern');
      }
      if (schema.format) {
        const formatError = this.validateFormat(normalizedValue, schema.format);
        if (formatError) {
          errors.push(formatError);
        }
      }
    }

    // Number validations
    if (schema.type === 'number' && typeof normalizedValue === 'number') {
      if (schema.min !== undefined && normalizedValue < schema.min) {
        errors.push('min');
      }
      if (schema.max !== undefined && normalizedValue > schema.max) {
        errors.push('max');
      }
    }

    // Array validation
    if (schema.type === 'array' && Array.isArray(normalizedValue)) {
      if (schema.items) {
        const arrayErrors: string[] = [];
        const normalizedArray: unknown[] = [];

        for (let i = 0; i < normalizedValue.length; i++) {
          const itemResult = this.validateField(`${fieldName}[${i}]`, normalizedValue[i], schema.items);
          if (itemResult.errors.length > 0) {
            arrayErrors.push(...itemResult.errors.map(err => `[${i}].${err}`));
          }
          normalizedArray.push(itemResult.normalizedValue !== undefined ? itemResult.normalizedValue : normalizedValue[i]);
        }

        if (arrayErrors.length > 0) {
          errors.push(...arrayErrors);
        } else {
          normalizedValue = normalizedArray;
        }
      }
    }

    // Object validation
    if (schema.type === 'object' && normalizedValue && typeof normalizedValue === 'object') {
      if (schema.properties) {
        const objectErrors: string[] = [];
        const normalizedObject: Record<string, unknown> = { ...(normalizedValue as Record<string, unknown>) };

        for (const [propName, propSchema] of Object.entries(schema.properties)) {
          const propResult = this.validateField(`${fieldName}.${propName}`, (normalizedValue as Record<string, unknown>)[propName], propSchema);
          if (propResult.errors.length > 0) {
            objectErrors.push(...propResult.errors.map(err => `${propName}.${err}`));
          }
          if (propResult.normalizedValue !== undefined) {
            normalizedObject[propName] = propResult.normalizedValue;
          }
        }

        if (objectErrors.length > 0) {
          errors.push(...objectErrors);
        } else {
          normalizedValue = normalizedObject;
        }
      }
    }

    return { errors, normalizedValue: normalizedValue !== value ? normalizedValue : undefined };
  }

  /**
   * Validates and coerces value to expected type
   */
  private validateAndCoerceType(value: unknown, expectedType: string): { error?: string; normalizedValue?: unknown } {
    switch (expectedType) {
      case 'string':
        if (typeof value === 'string') {
          return {};
        }
        if (value != null) {
          return { normalizedValue: String(value) };
        }
        return { error: 'type' };

      case 'number':
        if (typeof value === 'number' && !isNaN(value)) {
          return {};
        }
        if (typeof value === 'string') {
          const parsed = this.parseNumber(value);
          if (parsed !== null) {
            return { normalizedValue: parsed };
          }
        }
        return { error: 'type' };

      case 'boolean':
        if (typeof value === 'boolean') {
          return {};
        }
        if (typeof value === 'string') {
          const lower = value.toLowerCase().trim();
          if (['true', '1', 'yes', 'on'].includes(lower)) {
            return { normalizedValue: true };
          }
          if (['false', '0', 'no', 'off'].includes(lower)) {
            return { normalizedValue: false };
          }
        }
        return { error: 'type' };

      case 'array':
        if (Array.isArray(value)) {
          return {};
        }
        return { error: 'type' };

      case 'object':
        if (value && typeof value === 'object' && !Array.isArray(value)) {
          return {};
        }
        return { error: 'type' };

      case 'date':
        if (value instanceof Date) {
          return {};
        }
        if (typeof value === 'string') {
          const parsed = new Date(value);
          if (!isNaN(parsed.getTime())) {
            return { normalizedValue: parsed };
          }
        }
        return { error: 'type' };

      default:
        return {};
    }
  }

  /**
   * Parses numeric strings with various formats
   */
  private parseNumber(value: string): number | null {
    // Remove non-numeric characters except dots, commas, and minus
    let cleaned = value.trim().replace(/[^0-9.,-]/g, '');

    // Handle European format (1.234,56 -> 1234.56)
    if (cleaned.includes(',') && !cleaned.includes('.')) {
      cleaned = cleaned.replace(/,/g, '.');
    } else if (cleaned.includes(',') && cleaned.includes('.')) {
      // Assume comma is thousands separator
      cleaned = cleaned.replace(/,/g, '');
    }

    const parsed = parseFloat(cleaned);
    return isNaN(parsed) ? null : parsed;
  }

  /**
   * Validates string formats
   */
  private validateFormat(value: string, format: string): string | null {
    switch (format) {
      case 'email': {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(value) ? null : 'format';
      }

      case 'date': {
        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(value)) return 'format';
        const date = new Date(value);
        return isNaN(date.getTime()) ? 'format' : null;
      }

      case 'datetime': {
        const datetimeRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z?$/;
        if (!datetimeRegex.test(value)) return 'format';
        const datetime = new Date(value);
        return isNaN(datetime.getTime()) ? 'format' : null;
      }

      case 'url': {
        try {
          new URL(value);
          return null;
        } catch {
          return 'format';
        }
      }

      default:
        return null;
    }
  }

  /**
   * Checks if a value is provided (not null, undefined, or empty string)
   */
  private isValueProvided(value: unknown): boolean {
    if (value === null || value === undefined) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0;
    return true;
  }

  /**
   * Creates a deep clone of an object to prevent mutations
   */
  private deepClone<T>(obj: T): T {
    if (obj === null || typeof obj !== 'object') {
      return obj;
    }

    if (obj instanceof Date) {
      return new Date(obj.getTime()) as any;
    }

    if (Array.isArray(obj)) {
      return obj.map(item => this.deepClone(item)) as any;
    }

    const cloned: Record<string, unknown> = {};
    const source = obj as Record<string, unknown>;
    for (const key in source) {
      if (Object.prototype.hasOwnProperty.call(source, key)) {
        cloned[key] = this.deepClone(source[key]);
      }
    }

    return cloned as any;
  }
}

// Export default instance
export const validationEngine = new ValidationEngine();
export default validationEngine;
