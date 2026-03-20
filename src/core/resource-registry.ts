/**
 * Resource Registry - Simplified with RFC 6570 Templates
 *
 * Auto-registration pattern with:
 * - Direct array access for static resources
 * - RFC 6570 URI template support for dynamic resources
 */

import type {MCPResource, ResourceContent, ResourceProvider} from "./types.js";
import {TemplateRegistry} from "./resource-uri-templates.js";
import logger from "../utils/logger.js";

const resourceLogger = logger.child("resources");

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

// Global resources array - single source of truth
const resources: ResourceProvider[] = [];

// Template registry for RFC 6570 URI template support
const templateRegistry = new TemplateRegistry();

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
export function createAndRegisterResource(resource: ResourceProvider): ResourceProvider {
  if (resources.some((r) => r.uri === resource.uri)) {
    resourceLogger.warn(`Resource '${resource.uri}' already registered, overwriting...`);
  }

  resources.push(resource);

  if (resource.uri.includes("{")) {
    templateRegistry.registerTemplate(resource.uri);
    resourceLogger.info(`Resource registered (template): ${resource.uri}`);
  } else {
    resourceLogger.info(`Resource registered: ${resource.uri}`);
  }

  return resource;
}

/**
 * Unregister a resource by URI (used when TTL expires)
 */
export function unregisterResource(uri: string): void {
  const index = resources.findIndex((r) => r.uri === uri);
  if (index !== -1) {
    resources.splice(index, 1);
    resourceLogger.info(`Resource unregistered: ${uri}`);
  }
}

/**
 * Get all resource definitions (for MCP ListResources response)
 */
export function getResourceDefinitions(): MCPResource[] {
  return resources.map((provider) => ({
    uri: provider.uri,
    name: provider.name,
    description: provider.description,
    title: provider.title,
    mimeType: provider.mimeType,
    size: provider.size,
    schema: provider.schema,
    annotations: provider.annotations,
    toolset: provider.toolset,
    scope: provider.scope,
    capabilities: provider.capabilities,
  }));
}

/**
 * Get a resource by URI
 */
export function getResource(uri: string): ResourceProvider | undefined {
  return resources.find((r) => r.uri === uri);
}

/**
 * Read a resource (resources/read)
 */
export async function readResource(uri: string): Promise<{contents: RegistryContentBlock[]}> {
  const resource = getResource(uri);

  if (!resource) {
    throw new Error(`Resource not found: ${uri}`);
  }

  const content: ResourceContent = await resource.read();

  return {
    contents: [
      {
        uri: resource.uri,
        name: resource.name,
        title: resource.title,
        mimeType: resource.mimeType,
        size: resource.size,
        schema: resource.schema,
        annotations: resource.annotations,
        ...content,
      },
    ],
  };
}

/**
 * Get count of registered resources
 */
export function getResourceCount(): number {
  return resources.length;
}

/**
 * Check if a resource exists
 */
export function hasResource(uri: string): boolean {
  return resources.some((r) => r.uri === uri);
}

/**
 * Get all registered RFC 6570 URI template patterns
 */
export function getTemplatePatterns(): string[] {
  return templateRegistry.getTemplates();
}

/**
 * Get template registry (for advanced template operations)
 */
export function getTemplateRegistry(): TemplateRegistry {
  return templateRegistry;
}

export const resourceRegistry = {
  register: createAndRegisterResource,
  unregister: unregisterResource,
  listDefinitions: getResourceDefinitions,
  read: readResource,
  get count(): number {
    return getResourceCount();
  },
  has: hasResource,
  getTemplates: getTemplatePatterns,
  getTemplateRegistry,
};
