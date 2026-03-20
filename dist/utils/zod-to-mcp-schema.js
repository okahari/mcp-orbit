import { zodToJsonSchema } from 'zod-to-json-schema';
import { z } from 'zod';
/**
 * Deeply normalizes a JSON Schema so every `additionalProperties` is boolean.
 * Keep exported in this file to centralize MCP compatibility tweaks and make
 * future converter upgrades (e.g., if upstream fixes this) easy.
 */
export function fixAdditionalProperties(schema, fallback = true) {
    const clone = cloneSchema(schema);
    return normalize(clone, fallback);
}
/**
 * Recursively unwraps a Zod schema to check if its core type is a ZodArray.
 * This is necessary because methods like .describe() wrap the schema in a
 * ZodEffects object, which hides the underlying type.
 */
export function isZodArray(schema) {
    if (schema instanceof z.ZodArray) {
        return true;
    }
    if (schema instanceof z.ZodEffects) {
        return isZodArray(schema.innerType());
    }
    return false;
}
/**
 * Converts a Zod schema to JSON Schema and enforces MCP's requirement
 * that every `additionalProperties` field is a boolean.
 *
 * If the schema is an array type (even if wrapped), it will be wrapped
 * in an object with a 'result' property.
 */
export function zodToMcpJsonSchema(schema, options) {
    const { additionalPropertiesFallback = true, stripMetaSchema = true, ...converterOptions } = options ?? {};
    const jsonSchema = zodToJsonSchema(schema, converterOptions);
    const normalized = isZodArray(schema)
        ? fixAdditionalProperties({
            type: 'object',
            properties: {
                result: jsonSchema,
            },
        }, additionalPropertiesFallback)
        : fixAdditionalProperties(jsonSchema, additionalPropertiesFallback);
    return stripMetaSchema ? removeMetaSchema(normalized) : normalized;
}
export default zodToMcpJsonSchema;
function removeMetaSchema(node) {
    if (Array.isArray(node)) {
        return node.map((item) => removeMetaSchema(item));
    }
    if (node === null || typeof node !== 'object') {
        return node;
    }
    const result = {};
    for (const [key, value] of Object.entries(node)) {
        if (key === '$schema') {
            continue;
        }
        result[key] = removeMetaSchema(value);
    }
    return result;
}
function normalize(node, fallback) {
    if (Array.isArray(node)) {
        return node.map((child) => normalize(child, fallback));
    }
    if (node === null || typeof node !== 'object') {
        return node;
    }
    const result = { ...node };
    if ('additionalProperties' in result && typeof result.additionalProperties !== 'boolean') {
        result.additionalProperties = fallback;
    }
    for (const key of Object.keys(result)) {
        if (key === 'additionalProperties')
            continue;
        result[key] = normalize(result[key], fallback);
    }
    return result;
}
function cloneSchema(schema) {
    if (typeof structuredClone === 'function') {
        return structuredClone(schema);
    }
    return JSON.parse(JSON.stringify(schema));
}
//# sourceMappingURL=zod-to-mcp-schema.js.map