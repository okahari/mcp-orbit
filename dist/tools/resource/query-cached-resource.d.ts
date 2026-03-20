/**
 * Query Cached Resource Tool
 *
 * Allows LLM to filter and query datasets cached by previous tool calls.
 * This tool provides efficient access to large datasets without re-fetching.
 *
 * IMPORTANT: This tool is specifically designed for filtering cached data.
 * When a tool response includes "Stored at: cache://...", the LLM MUST use this tool
 * instead of re-calling the original tool.
 */
import { z } from "zod";
import type { MCPToolResult } from "../../core/types.js";
export declare const queryCachedResource: {
    definition: {
        name: string;
        description: string;
        inputSchema: {
            type: string;
        };
        tags: string[];
    };
    runtimeInputSchema: z.ZodObject<{
        resourceUri: z.ZodString;
        filters: z.ZodOptional<z.ZodArray<z.ZodObject<{
            field: z.ZodString;
            operator: z.ZodDefault<z.ZodEnum<["eq", "neq", "gt", "gte", "lt", "lte", "contains", "<", "<=", ">", ">=", "==", "===", "!=", "!=="]>>;
            value: z.ZodUnion<[z.ZodString, z.ZodNumber, z.ZodBoolean, z.ZodArray<z.ZodUnion<[z.ZodString, z.ZodNumber, z.ZodBoolean]>, "many">]>;
        }, "strip", z.ZodTypeAny, {
            value: string | number | boolean | (string | number | boolean)[];
            field: string;
            operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "<" | "<=" | ">" | ">=" | "==" | "===" | "!=" | "!==";
        }, {
            value: string | number | boolean | (string | number | boolean)[];
            field: string;
            operator?: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "<" | "<=" | ">" | ">=" | "==" | "===" | "!=" | "!==" | undefined;
        }>, "many">>;
        limit: z.ZodDefault<z.ZodNumber>;
        offset: z.ZodDefault<z.ZodNumber>;
    }, "strip", z.ZodTypeAny, {
        resourceUri: string;
        limit: number;
        offset: number;
        filters?: {
            value: string | number | boolean | (string | number | boolean)[];
            field: string;
            operator: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "<" | "<=" | ">" | ">=" | "==" | "===" | "!=" | "!==";
        }[] | undefined;
    }, {
        resourceUri: string;
        filters?: {
            value: string | number | boolean | (string | number | boolean)[];
            field: string;
            operator?: "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "contains" | "<" | "<=" | ">" | ">=" | "==" | "===" | "!=" | "!==" | undefined;
        }[] | undefined;
        limit?: number | undefined;
        offset?: number | undefined;
    }>;
    runtimeOutputSchema: z.ZodObject<{
        resourceUri: z.ZodString;
        matchedCount: z.ZodNumber;
        returnedCount: z.ZodNumber;
        filters: z.ZodString;
        data: z.ZodArray<z.ZodAny, "many">;
    }, "strip", z.ZodTypeAny, {
        data: any[];
        resourceUri: string;
        filters: string;
        matchedCount: number;
        returnedCount: number;
    }, {
        data: any[];
        resourceUri: string;
        filters: string;
        matchedCount: number;
        returnedCount: number;
    }>;
    tags: string[];
    execute(args: unknown): Promise<MCPToolResult>;
};
//# sourceMappingURL=query-cached-resource.d.ts.map