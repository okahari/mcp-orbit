/**
 * Resource Registry - Simplified with RFC 6570 Templates
 *
 * Auto-registration pattern with:
 * - Direct array access for static resources
 * - RFC 6570 URI template support for dynamic resources
 */
import type { MCPResource, ResourceProvider } from "./types.js";
import { TemplateRegistry } from "./resource-uri-templates.js";
type RegistryContentBlock = {
    uri: string;
    name?: string;
    title?: string;
    mimeType?: string;
    text?: string;
    blob?: string;
    annotations?: MCPResource["annotations"];
    size?: number;
    schema?: MCPResource["schema"];
};
/**
 * Create and register a resource provider
 *
 * Usage:
 *   const resource = createAndRegisterResource({ uri, name, read: async () => ({ text }) });
 *
 * Supports both static URIs and RFC 6570 URI templates:
 *   - Static: "cache://users/123"
 *   - Template: "cache://users/{id}"
 *
 * This function is called during resource module imports (auto-registration pattern)
 */
export declare function createAndRegisterResource(resource: ResourceProvider): ResourceProvider;
/**
 * Unregister a resource by URI (used when TTL expires)
 */
export declare function unregisterResource(uri: string): void;
/**
 * Get all resource definitions (for MCP ListResources response)
 */
export declare function getResourceDefinitions(): MCPResource[];
/**
 * Get a resource by URI
 */
export declare function getResource(uri: string): ResourceProvider | undefined;
/**
 * Read a resource (resources/read)
 */
export declare function readResource(uri: string): Promise<{
    contents: RegistryContentBlock[];
}>;
/**
 * Get count of registered resources
 */
export declare function getResourceCount(): number;
/**
 * Check if a resource exists
 */
export declare function hasResource(uri: string): boolean;
/**
 * Get all registered RFC 6570 URI template patterns
 */
export declare function getTemplatePatterns(): string[];
/**
 * Get template registry (for advanced template operations)
 */
export declare function getTemplateRegistry(): TemplateRegistry;
export declare const resourceRegistry: {
    register: typeof createAndRegisterResource;
    unregister: typeof unregisterResource;
    listDefinitions: typeof getResourceDefinitions;
    read: typeof readResource;
    readonly count: number;
    has: typeof hasResource;
    getTemplates: typeof getTemplatePatterns;
    getTemplateRegistry: typeof getTemplateRegistry;
};
export {};
//# sourceMappingURL=resource-registry.d.ts.map