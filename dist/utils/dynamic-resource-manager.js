/**
 * Dynamic Resource Manager
 *
 * Manages automatic resource creation for large tool results.
 * Key features:
 * - Auto-detection of large responses
 * - Dynamic resource registration
 * - Persistent storage with TTL
 * - Schema generation for safe querying
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { resourceRegistry } from "../core/resource-registry.js";
import { getTool } from "../core/server.js";
import logger from "./logger.js";
const resourceLogger = logger.child("resource-manager");
// ============================================================================
// DYNAMIC RESOURCE MANAGER
// ============================================================================
export class DynamicResourceManager {
    dataDir = path.join(process.cwd(), "data", "resources");
    metadata = new Map();
    defaultTTL = 72 * 60 * 60 * 1000; // 72 hours
    largeDataThreshold = 5000; // 5KB
    maxSchemaDepth = 4;
    maxSchemaProperties = 32;
    cacheDisabledLogged = false;
    allowedStoredMetaKeys = new Set([
        "uri",
        "toolName",
        "source",
        "timestamp",
        "size",
        "expiresAt",
        "schema",
        "itemCount",
    ]);
    constructor() {
        this.initialize();
    }
    /**
     * Initialize resource manager
     */
    async initialize() {
        try {
            await fs.mkdir(this.dataDir, { recursive: true });
            await this.loadResourcesFromDisk();
        }
        catch (error) {
            resourceLogger.error("Initialization failed:", error);
        }
    }
    /**
     * Load resources from disk (scan directory and read metadata from files)
     */
    async loadResourcesFromDisk() {
        try {
            const files = await fs.readdir(this.dataDir);
            for (const file of files) {
                if (!file.endsWith(".json"))
                    continue;
                const filePath = path.join(this.dataDir, file);
                const resourceId = path.basename(file, ".json");
                try {
                    const fileContent = await fs.readFile(filePath, "utf-8");
                    const parsed = JSON.parse(fileContent);
                    const data = parsed.data;
                    const rawMeta = parsed._meta ?? {};
                    const storedMeta = this.normalizeStoredMetadata(rawMeta, data, resourceId);
                    const metadata = this.buildRuntimeMetadata(storedMeta, filePath, data);
                    this.metadata.set(metadata.uri, metadata);
                    this.registerResource(metadata.uri, metadata, filePath);
                    const sanitizedMeta = this.toStoredMetadata(metadata);
                    const hasDeprecatedKeys = Object.keys(rawMeta ?? {}).some((key) => !this.allowedStoredMetaKeys.has(key));
                    const metaMismatch = JSON.stringify(rawMeta ?? {}) !== JSON.stringify(sanitizedMeta);
                    if (hasDeprecatedKeys || metaMismatch) {
                        await fs.writeFile(filePath, JSON.stringify({ _meta: sanitizedMeta, data }, null, 2), "utf-8");
                    }
                }
                catch (error) {
                    resourceLogger.error(`Failed to load resource ${file}:`, error);
                }
            }
            if (this.metadata.size > 0) {
                resourceLogger.info(`Loaded ${this.metadata.size} resources from disk`);
            }
            this.cleanupExpiredResources();
        }
        catch (error) {
            if (error.code !== "ENOENT") {
                resourceLogger.error("Failed to load resources from disk:", error);
            }
        }
    }
    normalizeStoredMetadata(rawMeta, data, resourceId) {
        const toolName = this.resolveToolName(rawMeta?.toolName, resourceId);
        const source = typeof rawMeta?.source === "string" ? rawMeta.source : undefined;
        const timestamp = typeof rawMeta?.timestamp === "number" ? rawMeta.timestamp : Date.now();
        const uri = typeof rawMeta?.uri === "string" ? rawMeta.uri : `cache://tools/${toolName}-${timestamp}`;
        const size = typeof rawMeta?.size === "number" ? rawMeta.size : data !== undefined ? JSON.stringify(data).length : 0;
        const expiresAt = typeof rawMeta?.expiresAt === "number" ? rawMeta.expiresAt : timestamp + this.defaultTTL;
        const schema = rawMeta?.schema && typeof rawMeta.schema === "object" ? rawMeta.schema : undefined;
        const itemCount = typeof rawMeta?.itemCount === "number" ? rawMeta.itemCount : Array.isArray(data) ? data.length : undefined;
        return {
            uri,
            toolName,
            source,
            timestamp,
            size,
            expiresAt,
            schema,
            itemCount,
        };
    }
    buildRuntimeMetadata(storedMeta, filePath, data) {
        const schema = storedMeta.schema ?? this.generateSchema(data);
        const itemCount = storedMeta.itemCount ?? (Array.isArray(data) ? data.length : undefined);
        return {
            ...storedMeta,
            schema,
            itemCount,
            filePath,
            title: this.buildTitle(storedMeta.toolName),
            annotations: this.createAnnotations(storedMeta.timestamp),
        };
    }
    toStoredMetadata(metadata) {
        return {
            uri: metadata.uri,
            toolName: metadata.toolName,
            source: metadata.source,
            timestamp: metadata.timestamp,
            size: metadata.size,
            expiresAt: metadata.expiresAt,
            schema: metadata.schema,
            itemCount: metadata.itemCount,
        };
    }
    resolveToolName(toolNameCandidate, resourceId) {
        if (typeof toolNameCandidate === "string" && toolNameCandidate.length > 0) {
            return toolNameCandidate;
        }
        const segments = resourceId.split("-");
        if (segments.length <= 1) {
            return resourceId || "unknown-tool";
        }
        segments.pop(); // remove timestamp segment
        const name = segments.join("-");
        return name.length > 0 ? name : "unknown-tool";
    }
    buildTitle(toolName) {
        return `Cached dataset from ${toolName}`;
    }
    /**
     * Store tool result as MCP resource if it's large
     * Returns resource URI if stored, undefined if result is small
     */
    async storeIfLarge(toolName, result, options = {}) {
        if (this.isCacheDisabled()) {
            if (!this.cacheDisabledLogged) {
                resourceLogger.warn("Caching disabled via GREMBEL_MCP_DISABLE_CACHE");
                this.cacheDisabledLogged = true;
            }
            return undefined;
        }
        const resultSize = JSON.stringify(result).length;
        if (resultSize < this.largeDataThreshold) {
            return undefined;
        }
        return await this.store(toolName, result, options);
    }
    /**
     * Store tool result as MCP resource (regardless of size)
     */
    async store(toolName, result, options = {}) {
        const { ttl = this.defaultTTL, namespace = "cache" } = options;
        const timestamp = Date.now();
        const resourceId = `${toolName}-${timestamp}`;
        const uri = `${namespace}://tools/${resourceId}`;
        const filePath = path.join(this.dataDir, `${resourceId}.json`);
        const schema = this.resolveSchema(result, options);
        const itemCount = Array.isArray(result) ? result.length : undefined;
        const annotations = this.createAnnotations(timestamp);
        const metadata = {
            uri,
            toolName,
            source: options.source,
            timestamp,
            size: JSON.stringify(result).length,
            filePath,
            expiresAt: timestamp + ttl,
            schema,
            itemCount,
            title: this.buildTitle(toolName),
            annotations,
        };
        this.metadata.set(uri, metadata);
        const fileContent = {
            _meta: this.toStoredMetadata(metadata),
            data: result,
        };
        await fs.writeFile(filePath, JSON.stringify(fileContent, null, 2), "utf-8");
        this.registerResource(uri, metadata, filePath);
        resourceLogger.info(`Stored ${metadata.size} bytes at ${uri} (expires in ${ttl / 1000}s)`);
        return uri;
    }
    /**
     * Register resource with MCP resource registry
     */
    registerResource(uri, metadata, filePath) {
        const title = metadata.title ?? `Cached result from ${metadata.toolName}`;
        resourceRegistry.register({
            uri,
            name: `Tool result: ${metadata.toolName}`,
            title,
            description: this.describeSchema(metadata),
            mimeType: "application/json",
            size: metadata.size,
            schema: metadata.schema,
            annotations: metadata.annotations,
            async read() {
                const file = await fs.readFile(metadata.filePath ?? filePath, "utf-8");
                const parsed = JSON.parse(file);
                return {
                    text: JSON.stringify(parsed.data, null, 2),
                };
            },
        });
    }
    /**
     * Generate schema description for logs / chat messages
     */
    describeSchema(metadata) {
        const schemaText = this.describeSchemaNode(metadata.schema);
        if (metadata.itemCount !== undefined) {
            return `${schemaText} (${metadata.itemCount} items, ${this.formatBytes(metadata.size)})`;
        }
        return `${schemaText} (${this.formatBytes(metadata.size)})`;
    }
    describeSchemaNode(schema, depth = 0) {
        if (!schema) {
            return "unknown structure";
        }
        const type = Array.isArray(schema.type) ? schema.type.join("|") : schema.type;
        if (type === "array" && schema.items) {
            return `array of ${this.describeSchemaNode(schema.items, depth + 1)}`;
        }
        if (type === "object" && schema.properties) {
            const keys = Object.keys(schema.properties).slice(0, 5);
            if (keys.length > 0) {
                return depth === 0 ? `object (keys: ${keys.join(", ")})` : `object (${keys.join(", ")})`;
            }
            return "object";
        }
        return type ?? "unknown";
    }
    createAnnotations(timestamp) {
        return {
            audience: ["assistant"],
            priority: 0.5,
            lastModified: new Date(timestamp).toISOString(),
        };
    }
    pickSample(items) {
        for (const item of items) {
            if (item !== undefined && item !== null) {
                return item;
            }
        }
        return undefined;
    }
    generateSchema(data, depth = 0) {
        if (depth >= this.maxSchemaDepth) {
            return { type: "unknown" };
        }
        if (data === null || data === undefined) {
            return { type: "null" };
        }
        if (Array.isArray(data)) {
            const sample = this.pickSample(data);
            if (sample === undefined) {
                return { type: "array" };
            }
            return { type: "array", items: this.generateSchema(sample, depth + 1) };
        }
        const valueType = typeof data;
        if (valueType !== "object") {
            return { type: valueType };
        }
        // Objects: capture up to maxSchemaProperties keys for better schema details
        const entries = Object.entries(data);
        if (entries.length === 0) {
            return { type: "object" };
        }
        const properties = {};
        for (const [key, value] of entries.slice(0, this.maxSchemaProperties)) {
            properties[key] = this.generateSchema(value, depth + 1);
        }
        const schema = {
            type: "object",
            properties,
        };
        if (entries.length > this.maxSchemaProperties) {
            const remainingSample = this.pickSample(entries.slice(this.maxSchemaProperties).map(([, value]) => value));
            if (remainingSample !== undefined) {
                schema.additionalProperties = this.generateSchema(remainingSample, depth + 1);
            }
        }
        return schema;
    }
    /**
     * Get metadata for a resource
     */
    getMetadata(uri) {
        return this.metadata.get(uri);
    }
    /**
     * Get sanitized metadata for clients (no internal paths)
     */
    getPublicMetadata(uri) {
        const metadata = this.metadata.get(uri);
        if (!metadata) {
            return undefined;
        }
        return this.toStoredMetadata(metadata);
    }
    /**
     * List all active resources
     */
    listResources() {
        this.cleanupExpiredResources();
        return Array.from(this.metadata.values())
            .filter((m) => m.expiresAt > Date.now())
            .sort((a, b) => b.timestamp - a.timestamp);
    }
    /**
     * Generate chat-friendly message about stored resource
     */
    getChatMessage(uri) {
        const metadata = this.metadata.get(uri);
        if (!metadata) {
            return [`resourceUri: "${uri}"`, "size: unknown", "data_schema: type: unknown, properties: none"].join("\n");
        }
        const resourceUriLine = `resourceUri: "${uri}"`;
        const sizeLine = `size: ${this.formatBytes(metadata.size)}`;
        const dataSchemaLine = this.buildDataSchemaLine(metadata.schema);
        return [resourceUriLine, sizeLine, dataSchemaLine].join("\n");
    }
    formatBytes(bytes) {
        if (bytes < 1024)
            return `${bytes} B`;
        if (bytes < 1024 * 1024)
            return `${(bytes / 1024).toFixed(1)} KB`;
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    buildDataSchemaLine(schema) {
        const type = this.describeSchemaType(schema);
        const properties = this.extractSchemaPropertyNames(schema);
        const propertiesText = properties.length > 0 ? properties.join(", ") : "none";
        return `data_schema: type: ${type}, properties: ${propertiesText}`;
    }
    describeSchemaType(schema) {
        if (!schema) {
            return "unknown";
        }
        const types = this.normalizeSchemaTypes(schema.type);
        if (types.includes("array")) {
            const itemType = this.describeSchemaType(schema.items);
            return itemType === "unknown" ? "array" : `array<${itemType}>`;
        }
        if (types.includes("object")) {
            return "object";
        }
        return types[0] ?? "unknown";
    }
    extractSchemaPropertyNames(schema) {
        if (!schema) {
            return [];
        }
        const types = this.normalizeSchemaTypes(schema.type);
        if (types.includes("array")) {
            const fromItems = this.extractSchemaPropertyNames(schema.items);
            if (fromItems.length > 0) {
                return fromItems;
            }
            return ["items"];
        }
        if (types.includes("object")) {
            if (schema.properties) {
                return Object.keys(schema.properties).slice(0, this.maxSchemaProperties);
            }
            if (schema.additionalProperties) {
                return this.extractSchemaPropertyNames(schema.additionalProperties);
            }
        }
        return [];
    }
    normalizeSchemaTypes(type) {
        if (!type) {
            return [];
        }
        return Array.isArray(type) ? type : [type];
    }
    resolveSchema(result, options) {
        const provided = this.sanitizeSchema(options.schema);
        if (provided) {
            return provided;
        }
        const fromTool = this.getToolOutputSchema(options.toolDefinitionName);
        if (fromTool) {
            return fromTool;
        }
        return this.generateSchema(result);
    }
    sanitizeSchema(schema) {
        if (!schema || typeof schema !== "object") {
            return undefined;
        }
        try {
            return JSON.parse(JSON.stringify(schema));
        }
        catch {
            return undefined;
        }
    }
    getToolOutputSchema(toolDefinitionName) {
        if (!toolDefinitionName) {
            return undefined;
        }
        const tool = getTool(toolDefinitionName);
        if (!tool?.definition?.outputSchema) {
            return undefined;
        }
        return this.sanitizeSchema(tool.definition.outputSchema);
    }
    cleanupExpiredResources() {
        const now = Date.now();
        for (const [uri, metadata] of Array.from(this.metadata.entries())) {
            if (metadata.expiresAt <= now) {
                this.metadata.delete(uri);
                resourceRegistry.unregister(uri);
                void fs.unlink(metadata.filePath).catch(() => undefined);
                resourceLogger.info(`Expired resource removed: ${uri}`);
            }
        }
    }
    isCacheDisabled() {
        const raw = process.env.GREMBEL_MCP_DISABLE_CACHE;
        if (!raw) {
            return false;
        }
        const normalized = raw.trim().toLowerCase();
        return normalized === "1" || normalized === "true" || normalized === "yes";
    }
}
// ============================================================================
// SINGLETON INSTANCE
// ============================================================================
export const dynamicResourceManager = new DynamicResourceManager();
//# sourceMappingURL=dynamic-resource-manager.js.map