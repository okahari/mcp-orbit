/**
 * Store Cache Resource Tool
 *
 * Stores JSON payloads as cache:// resources for later querying.
 * Requires a valid GREMBEL_MCP_API_KEY to accept data.
 */
import { z } from "zod";
import { dynamicResourceManager } from "../../utils/dynamic-resource-manager.js";
import logger from "../../utils/logger.js";
import { zodToMcpJsonSchema } from "../../utils/zod-to-mcp-schema.js";
const cacheLogger = logger.child("store-cache-resource");
const JsonValueSchema = z.lazy(() => z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(JsonValueSchema),
    z.record(JsonValueSchema),
]));
const StoreCacheResourceInputSchema = z.object({
    toolName: z.string().min(1).describe("Original tool name that produced the payload."),
    payload: z.union([z.array(JsonValueSchema), z.record(JsonValueSchema)]).describe("JSON payload to store."),
    ttlDays: z
        .number()
        .int()
        .min(1)
        .max(90)
        .optional()
        .describe("Optional TTL in days (default from server config, max 90)."),
});
const StoreCacheResourceOutputSchema = z.object({
    resourceUri: z.string(),
    cached: z.boolean(),
    cacheExpiry: z.number().optional(),
    toolName: z.string(),
    source: z.string(),
});
function resolveTtlDays(requested) {
    if (requested && Number.isFinite(requested)) {
        return requested;
    }
    const envValue = process.env.GREMBEL_MCP_CACHE_TTL_DAYS;
    const parsed = envValue ? Number(envValue) : NaN;
    if (Number.isFinite(parsed) && parsed > 0) {
        return Math.min(Math.max(parsed, 1), 90);
    }
    return 28;
}
function ensureApiKeyConfigured() {
    const expected = process.env.GREMBEL_MCP_API_KEY?.trim();
    if (!expected) {
        return { ok: false, message: "GREMBEL_MCP_API_KEY not set on server." };
    }
    return { ok: true };
}
export const storeCacheResource = {
    definition: {
        name: "store_cache_resource",
        description: "Store JSON payloads as cache:// resources for later querying.",
        inputSchema: {
            ...zodToMcpJsonSchema(StoreCacheResourceInputSchema, {
                target: "jsonSchema7",
                $refStrategy: "none",
                allowedAdditionalProperties: true,
            }),
            type: "object",
        },
        outputSchema: zodToMcpJsonSchema(StoreCacheResourceOutputSchema, {
            target: "jsonSchema7",
            $refStrategy: "none",
            allowedAdditionalProperties: true,
        }),
        type: "object",
        tags: ["data-cache"],
    },
    runtimeInputSchema: StoreCacheResourceInputSchema,
    runtimeOutputSchema: StoreCacheResourceOutputSchema,
    tags: ["data-cache"],
    async execute(args) {
        const params = StoreCacheResourceInputSchema.parse(args);
        const auth = ensureApiKeyConfigured();
        if (!auth.ok) {
            return {
                content: [{ type: "text", text: `Unauthorized: ${auth.message}` }],
                isError: true,
            };
        }
        const ttlDays = resolveTtlDays(params.ttlDays);
        const ttlMs = ttlDays * 24 * 60 * 60 * 1000;
        const resourceUri = await dynamicResourceManager.store(params.toolName, params.payload, {
            ttl: ttlMs,
            source: "external",
        });
        const metadata = dynamicResourceManager.getPublicMetadata(resourceUri);
        const chatMessage = dynamicResourceManager.getChatMessage(resourceUri);
        cacheLogger.info(`Stored cache resource ${resourceUri} (ttl ${ttlDays}d)`);
        return {
            content: [{ type: "text", text: chatMessage }],
            structuredContent: {
                resourceUri,
                cached: true,
                cacheExpiry: metadata?.expiresAt,
                toolName: params.toolName,
                source: "external",
            },
            _meta: {
                resourceUri,
                cached: true,
                cacheExpiry: metadata?.expiresAt,
                toolName: "store_cache_resource",
            },
        };
    },
};
//# sourceMappingURL=store-cache-resource.js.map