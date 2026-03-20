import { zodToJsonSchema, type Options } from 'zod-to-json-schema';
import { z, type ZodTypeAny } from 'zod';
import type { JsonSchema } from '../core/types.js';

// Options are optional; wrap in Partial to allow calling with {} or nothing.
export type McpSchemaOptions = Partial<Options> & {
  /**
   * Fallback value used when normalizing non-boolean additionalProperties.
   * MCP requires boolean; default is true for permissive maps.
   */
  additionalPropertiesFallback?: boolean;
  /**
   * Removes "$schema" fields from generated JSON Schema.
   * Enabled by default to keep MCP payloads compact and uniform.
   */
  stripMetaSchema?: boolean;
};

/**
 * Deeply normalizes a JSON Schema so every `additionalProperties` is boolean.
 * Keep exported in this file to centralize MCP compatibility tweaks and make
 * future converter upgrades (e.g., if upstream fixes this) easy.
 */
export function fixAdditionalProperties<T>(schema: T, fallback = true): T {
  const clone = cloneSchema(schema);
  return normalize(clone, fallback);
}

/**
 * Recursively unwraps a Zod schema to check if its core type is a ZodArray.
 * This is necessary because methods like .describe() wrap the schema in a
 * ZodEffects object, which hides the underlying type.
 */
export function isZodArray(schema: ZodTypeAny): boolean {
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
export function zodToMcpJsonSchema(
  schema: ZodTypeAny,
  options?: McpSchemaOptions,
) {
  const {
    additionalPropertiesFallback = true,
    stripMetaSchema = true,
    ...converterOptions
  } = options ?? {};
  const jsonSchema = zodToJsonSchema(schema, converterOptions as Options | undefined) as JsonSchema;

  const normalized = isZodArray(schema)
    ? fixAdditionalProperties(
        {
          type: 'object',
          properties: {
            result: jsonSchema,
          },
        },
        additionalPropertiesFallback,
      )
    : fixAdditionalProperties(jsonSchema, additionalPropertiesFallback);

  return stripMetaSchema ? removeMetaSchema(normalized) : normalized;
}

export default zodToMcpJsonSchema;

function removeMetaSchema<T>(node: T): T {
  if (Array.isArray(node)) {
    return node.map((item) => removeMetaSchema(item)) as T;
  }

  if (node === null || typeof node !== 'object') {
    return node;
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key === '$schema') {
      continue;
    }
    result[key] = removeMetaSchema(value);
  }

  return result as T;
}

function normalize(node: unknown, fallback: boolean): any {
  if (Array.isArray(node)) {
    return node.map((child) => normalize(child, fallback));
  }

  if (node === null || typeof node !== 'object') {
    return node;
  }

  const result: Record<string, unknown> = { ...(node as Record<string, unknown>) };

  if ('additionalProperties' in result && typeof result.additionalProperties !== 'boolean') {
    result.additionalProperties = fallback;
  }

  for (const key of Object.keys(result)) {
    if (key === 'additionalProperties') continue;
    result[key] = normalize(result[key], fallback);
  }

  return result;
}

function cloneSchema<T>(schema: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(schema);
  }
  return JSON.parse(JSON.stringify(schema));
}
