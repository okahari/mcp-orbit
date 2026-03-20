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
import type { ResourceAnnotations, ResourceSchema } from "../core/types.js";
export interface ResourceMetadata {
    uri: string;
    toolName: string;
    source?: string;
    timestamp: number;
    size: number;
    expiresAt: number;
    schema: ResourceSchema;
    itemCount?: number;
    filePath: string;
    title?: string;
    annotations?: ResourceAnnotations;
}
interface StoredResourceMetadata {
    uri: string;
    toolName: string;
    source?: string;
    timestamp: number;
    size: number;
    expiresAt: number;
    schema?: ResourceSchema;
    itemCount?: number;
}
export interface StoreOptions {
    ttl?: number;
    namespace?: string;
    schema?: ResourceSchema;
    toolDefinitionName?: string;
    source?: string;
}
export declare class DynamicResourceManager {
    dataDir: string;
    metadata: Map<string, ResourceMetadata>;
    private defaultTTL;
    private largeDataThreshold;
    private maxSchemaDepth;
    private maxSchemaProperties;
    private cacheDisabledLogged;
    private readonly allowedStoredMetaKeys;
    constructor();
    /**
     * Initialize resource manager
     */
    private initialize;
    /**
     * Load resources from disk (scan directory and read metadata from files)
     */
    private loadResourcesFromDisk;
    private normalizeStoredMetadata;
    private buildRuntimeMetadata;
    private toStoredMetadata;
    private resolveToolName;
    private buildTitle;
    /**
     * Store tool result as MCP resource if it's large
     * Returns resource URI if stored, undefined if result is small
     */
    storeIfLarge(toolName: string, result: any, options?: StoreOptions): Promise<string | undefined>;
    /**
     * Store tool result as MCP resource (regardless of size)
     */
    store(toolName: string, result: any, options?: StoreOptions): Promise<string>;
    /**
     * Register resource with MCP resource registry
     */
    private registerResource;
    /**
     * Generate schema description for logs / chat messages
     */
    private describeSchema;
    private describeSchemaNode;
    private createAnnotations;
    private pickSample;
    private generateSchema;
    /**
     * Get metadata for a resource
     */
    getMetadata(uri: string): ResourceMetadata | undefined;
    /**
     * Get sanitized metadata for clients (no internal paths)
     */
    getPublicMetadata(uri: string): StoredResourceMetadata | undefined;
    /**
     * List all active resources
     */
    listResources(): ResourceMetadata[];
    /**
     * Generate chat-friendly message about stored resource
     */
    getChatMessage(uri: string): string;
    private formatBytes;
    private buildDataSchemaLine;
    private describeSchemaType;
    private extractSchemaPropertyNames;
    private normalizeSchemaTypes;
    private resolveSchema;
    private sanitizeSchema;
    private getToolOutputSchema;
    private cleanupExpiredResources;
    private isCacheDisabled;
}
export declare const dynamicResourceManager: DynamicResourceManager;
export {};
//# sourceMappingURL=dynamic-resource-manager.d.ts.map