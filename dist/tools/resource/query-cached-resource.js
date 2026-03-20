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
import { dynamicResourceManager } from "../../utils/dynamic-resource-manager.js";
import { promises as fs } from "node:fs";
import path from "node:path";
import logger from "../../utils/logger.js";
import { zodToMcpJsonSchema } from "../../utils/zod-to-mcp-schema.js";
const queryLogger = logger.child("query-cached-resource");
// ============================================================================
// SCHEMAS
// ============================================================================
const FilterValueSchema = z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.array(z.union([z.string(), z.number(), z.boolean()])),
]);
const FilterSchema = z.object({
    field: z
        .string()
        .min(1)
        .describe('Field name to filter on. Use dot-notation for nested fields (e.g., "price" or "meta.volume")'),
    operator: z
        .enum(["eq", "neq", "gt", "gte", "lt", "lte", "contains", "<", "<=", ">", ">=", "==", "===", "!=", "!=="])
        .default("eq")
        .describe('Comparison operator: eq/==, neq/!=, gt/>, gte/>=, lt/<, lte/<=, contains. Both string literals ("lt") and symbols ("<") are supported.'),
    value: FilterValueSchema.describe("Value to compare against. String, number, boolean, or array of primitives."),
});
const QueryCachedResourceInputSchema = z.object({
    resourceUri: z
        .string()
        .min(1)
        .describe('Cache URI from previous tool response (e.g., "cache://tools/trading-pairs-1762175218714")'),
    filters: z
        .array(FilterSchema)
        .optional()
        .describe("Array of filter conditions (combined with AND logic). Use clean field names without X/Z prefixes."),
    limit: z.number().int().min(1).max(100).default(20).describe("Max rows to return (default 20, max 100)"),
    offset: z.number().int().min(0).default(0).describe("Rows to skip for pagination"),
});
const QueryCachedResourceOutputSchema = z.object({
    resourceUri: z.string(),
    matchedCount: z.number(),
    returnedCount: z.number(),
    filters: z.string(),
    data: z.array(z.any()),
});
// ============================================================================
// HELPERS
// ============================================================================
function getFieldValue(record, pathSegments) {
    let current = record;
    for (const segment of pathSegments) {
        if (current === null || current === undefined) {
            return undefined;
        }
        current = current[segment];
    }
    return current;
}
function compareValues(operator, left, right) {
    switch (operator) {
        case "eq":
        case "==":
        case "===":
            return left === right;
        case "neq":
        case "!=":
        case "!==":
            return left !== right;
        case "gt":
        case ">":
            return typeof left === "number" && typeof right === "number" ? left > right : false;
        case "gte":
        case ">=":
            return typeof left === "number" && typeof right === "number" ? left >= right : false;
        case "lt":
        case "<":
            return typeof left === "number" && typeof right === "number" ? left < right : false;
        case "lte":
        case "<=":
            return typeof left === "number" && typeof right === "number" ? left <= right : false;
        case "contains":
            if (typeof left === "string" && typeof right === "string") {
                return left.toLowerCase().includes(right.toLowerCase());
            }
            if (Array.isArray(left)) {
                return left.includes(right);
            }
            return false;
        default:
            return false;
    }
}
async function loadDataset(resourceUri) {
    const metadataFromMap = dynamicResourceManager.getMetadata(resourceUri);
    const resourceId = resourceUri.split("/").pop();
    if (!resourceId) {
        throw new Error(`Unable to resolve resource file for URI: ${resourceUri}`);
    }
    const fallbackFilePath = path.join(dynamicResourceManager.dataDir, `${resourceId}.json`);
    const filePath = metadataFromMap?.filePath ?? fallbackFilePath;
    const file = await fs.readFile(filePath, "utf-8");
    const parsed = JSON.parse(file);
    const payload = parsed.data;
    const metadata = metadataFromMap ?? parsed._meta;
    if (!metadata) {
        throw new Error(`Unknown resource: ${resourceUri}. Make sure the URI was returned by a previous tool call.`);
    }
    return { metadata, payload };
}
function executeFilters(dataset, params) {
    const matches = dataset.filter((item) => {
        if (!params.filters || params.filters.length === 0) {
            return true;
        }
        return params.filters.every((filter) => {
            const pathSegments = filter.field.split(".").filter(Boolean);
            const value = getFieldValue(item, pathSegments);
            return compareValues(filter.operator, value, filter.value);
        });
    });
    const slice = matches.slice(params.offset, params.offset + params.limit);
    return { matches, slice };
}
function describeFilters(filters) {
    if (!filters || filters.length === 0) {
        return "No filters applied (returning full dataset slice).";
    }
    return filters.map((filter) => `${filter.field} ${filter.operator} ${JSON.stringify(filter.value)}`).join(" AND ");
}
// ============================================================================
// TOOL DEFINITION
// ============================================================================
export const queryCachedResource = {
    definition: {
        name: "query_cached_resource",
        description: "Query and filter datasets stored at cache:// URIs. Use this instead of re-calling the original tool.",
        inputSchema: {
            ...zodToMcpJsonSchema(QueryCachedResourceInputSchema, {
                target: "jsonSchema7",
                $refStrategy: "none",
                allowedAdditionalProperties: true,
            }),
            type: "object",
        },
        tags: ["data-filtering"],
    },
    runtimeInputSchema: QueryCachedResourceInputSchema,
    runtimeOutputSchema: QueryCachedResourceOutputSchema,
    tags: ["data-filtering"],
    async execute(args) {
        const params = QueryCachedResourceInputSchema.parse(args);
        queryLogger.debug(`Loading dataset from ${params.resourceUri}`);
        const { payload } = await loadDataset(params.resourceUri);
        // Convert payload to array if needed
        // If payload has a 'data' field that's an array, use that (common pattern for tool results)
        const dataset = Array.isArray(payload)
            ? payload
            : typeof payload === "object" && payload !== null && Array.isArray(payload.data)
                ? payload.data
                : typeof payload === "object" && payload !== null
                    ? Object.entries(payload).map(([key, value]) => ({ _key: key, ...value }))
                    : payload !== undefined
                        ? [payload]
                        : [];
        queryLogger.debug(`Dataset loaded: ${dataset.length} items, applying filters`);
        const { matches, slice } = executeFilters(dataset, params);
        const filterDescription = describeFilters(params.filters);
        queryLogger.info(`Query result: ${matches.length} matched, ${slice.length} returned (offset ${params.offset}, limit ${params.limit})`);
        const summary = [
            `Resource: ${params.resourceUri}`,
            `Matched rows: ${matches.length}`,
            `Returned rows: ${slice.length} (offset ${params.offset}, limit ${params.limit})`,
            "",
            "Filters:",
            filterDescription,
            "",
        ];
        if (slice.length > 0) {
            summary.push(JSON.stringify(slice, null, 2));
        }
        else {
            summary.push("(no rows matched filters)");
        }
        return {
            content: [
                {
                    type: "text",
                    text: summary.join("\n"),
                },
            ],
        };
    },
};
//# sourceMappingURL=query-cached-resource.js.map