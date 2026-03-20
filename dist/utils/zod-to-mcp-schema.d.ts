import { type Options } from 'zod-to-json-schema';
import { type ZodTypeAny } from 'zod';
import type { JsonSchema } from '../core/types.js';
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
export declare function fixAdditionalProperties<T>(schema: T, fallback?: boolean): T;
/**
 * Recursively unwraps a Zod schema to check if its core type is a ZodArray.
 * This is necessary because methods like .describe() wrap the schema in a
 * ZodEffects object, which hides the underlying type.
 */
export declare function isZodArray(schema: ZodTypeAny): boolean;
/**
 * Converts a Zod schema to JSON Schema and enforces MCP's requirement
 * that every `additionalProperties` field is a boolean.
 *
 * If the schema is an array type (even if wrapped), it will be wrapped
 * in an object with a 'result' property.
 */
export declare function zodToMcpJsonSchema(schema: ZodTypeAny, options?: McpSchemaOptions): JsonSchema | {
    type: string;
    properties: {
        result: JsonSchema;
    };
};
export default zodToMcpJsonSchema;
//# sourceMappingURL=zod-to-mcp-schema.d.ts.map