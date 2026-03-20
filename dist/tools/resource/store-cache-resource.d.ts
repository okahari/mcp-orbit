/**
 * Store Cache Resource Tool
 *
 * Stores JSON payloads as cache:// resources for later querying.
 * Requires a valid GREMBEL_MCP_API_KEY to accept data.
 */
import { z } from "zod";
import type { JsonSchema, MCPToolResult } from "../../core/types.js";
export declare const storeCacheResource: {
    definition: {
        name: string;
        description: string;
        inputSchema: {
            type: string;
        };
        outputSchema: JsonSchema;
        type: string;
        tags: string[];
    };
    runtimeInputSchema: z.ZodObject<{
        toolName: z.ZodString;
        payload: z.ZodUnion<[z.ZodArray<z.ZodType<any, z.ZodTypeDef, any>, "many">, z.ZodRecord<z.ZodString, z.ZodType<any, z.ZodTypeDef, any>>]>;
        ttlDays: z.ZodOptional<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        toolName: string;
        payload: any[] | Record<string, any>;
        ttlDays?: number | undefined;
    }, {
        toolName: string;
        payload: any[] | Record<string, any>;
        ttlDays?: number | undefined;
    }>;
    runtimeOutputSchema: z.ZodObject<{
        resourceUri: z.ZodString;
        cached: z.ZodBoolean;
        cacheExpiry: z.ZodOptional<z.ZodNumber>;
        toolName: z.ZodString;
        source: z.ZodString;
    }, "strip", z.ZodTypeAny, {
        toolName: string;
        source: string;
        resourceUri: string;
        cached: boolean;
        cacheExpiry?: number | undefined;
    }, {
        toolName: string;
        source: string;
        resourceUri: string;
        cached: boolean;
        cacheExpiry?: number | undefined;
    }>;
    tags: string[];
    execute(args: unknown): Promise<MCPToolResult>;
};
//# sourceMappingURL=store-cache-resource.d.ts.map