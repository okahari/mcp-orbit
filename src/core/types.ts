/**
 * Core Type Definitions
 *
 * Base types for the mcp-orbit framework.
 */

import {z} from "zod";

// ============================================================================
// MCP TOOL TYPES (per MCP spec)
// ============================================================================

/**
 * MCP Tool Definition — the description presented to the LLM.
 */
export interface MCPToolDefinition {
  name: string;
  description: string;
  inputSchema: JsonSchema;
  outputSchema?: JsonSchema;
  /** Classification tags — filtered by the workflow, not exposed to the LLM. */
  tags?: string[];
}

/**
 * JSON Schema (Draft-07 compatible)
 */
export interface JsonSchema {
  type: string;
  properties?: Record<string, any>;
  required?: string[];
  [key: string]: any;
}

/**
 * MCP Tool Result returned after execution.
 *
 * - `content`: Human-readable text for the LLM / conversation (supports multiple content types).
 * - `structuredContent`: Machine-readable data conforming to the tool's outputSchema.
 * - `_meta`: System metadata (cache info, resource URIs, etc.) — standard MCP field.
 * - `isError`: Set to true when the tool call failed.
 */
export interface MCPToolResult {
  content: MCPContent[];
  structuredContent?: any;
  _meta?: {
    resourceUri?: string;
    cached?: boolean;
    size?: number;
    cacheExpiry?: number;
    toolName?: string;
  };
  isError?: boolean;
}

/**
 * MCP content types
 */
export type MCPContent =
  | {type: "text"; text: string}
  | {type: "image"; data: string; mimeType: string}
  | {type: "resource"; resource: any};

// ============================================================================
// TOOL INTERFACE
// ============================================================================

/**
 * A complete tool combining its definition and execution logic.
 *
 * A tool:
 * 1. Describes itself via `definition` (for tools/list responses)
 * 2. Validates input at runtime via `runtimeInputSchema`
 * 3. Executes via `execute()`
 */
export interface Tool {
  /** Tool definition exposed in the tools/list response. */
  definition: MCPToolDefinition;

  /** Zod schema used for runtime argument validation in executeTool(). */
  runtimeInputSchema: z.ZodType<any>;
  /** Optional Zod schema for validating structuredContent before returning. */
  runtimeOutputSchema?: z.ZodType<any>;

  /** Classification tags — used for workflow filtering, not sent to the LLM. */
  tags?: string[];

  /** Execute the tool with validated arguments. */
  execute: (args: unknown) => Promise<MCPToolResult>;
}

// ============================================================================
// API PROVIDER INTERFACE
// ============================================================================

/**
 * Generic API provider interface.
 *
 * Implement this to wrap an external API (e.g. a trading exchange, weather service)
 * and expose it as a tool.
 */
export interface APIProvider {
  name: string;
  call(config: any, params?: any): Promise<MCPToolResult>;
}

// ============================================================================
// TOOL BUILDER (factory helper)
// ============================================================================

/**
 * Configuration for tool factory helpers.
 */
export interface ToolBuilderConfig<TInput extends z.ZodType, TConfig> {
  name: string;
  description: string;
  inputSchema: TInput;
  outputSchema?: z.ZodType<any>;
  apiConfig: TConfig;
  provider: APIProvider;
}

// ============================================================================
// RESOURCE TYPES (MCP spec: Context & Data)
// ============================================================================

/**
 * What operations are supported on a resource.
 */
export interface ResourceCapabilities {
  readable?: boolean;
  writable?: boolean;
  subscribable?: boolean;
}

/**
 * Extended metadata annotations for a resource.
 */
export interface ResourceAnnotations {
  audience?: Array<"user" | "assistant">;
  priority?: number;
  lastModified?: string;
  tags?: string[];
  category?: string;
  requiresAuth?: boolean;
}

/**
 * Structural type description for a resource's data.
 */
export interface ResourceSchema {
  type: string | string[];
  properties?: Record<string, ResourceSchema>;
  items?: ResourceSchema;
  required?: string[];
  additionalProperties?: ResourceSchema;
}

/**
 * MCP Resource Definition presented to clients.
 */
export interface MCPResource {
  /** Unique identifier, e.g. "cache://tools/my-result". */
  uri: string;
  name: string;
  description?: string;
  title?: string;
  mimeType?: string;
  size?: number;
  schema?: ResourceSchema;
  annotations?: ResourceAnnotations;
  /** Toolset this resource belongs to, e.g. "kraken", "weather". */
  toolset?: string;
  /** Resource scope/context, e.g. "account", "forecast". */
  scope?: string;
  capabilities?: ResourceCapabilities;
}

/**
 * Resource content block returned by resources/read.
 */
export interface ResourceContent {
  text?: string;
  blob?: string;
}

/**
 * Resource provider implementation — registers a readable resource.
 */
export interface ResourceProvider {
  uri: string;
  name: string;
  description?: string;
  title?: string;
  mimeType?: string;
  size?: number;
  schema?: ResourceSchema;
  annotations?: ResourceAnnotations;
  toolset?: string;
  scope?: string;
  capabilities?: ResourceCapabilities;
  read: () => Promise<ResourceContent>;
}

// ============================================================================
// PROMPT TYPES (MCP spec: Templated Messages & Workflows)
// ============================================================================

/**
 * A single argument accepted by a prompt template.
 */
export interface PromptArgument {
  name: string;
  description?: string;
  required?: boolean;
  type?: "string" | "number" | "boolean" | "array" | "object";
  default?: any;
  enum?: any[];
  pattern?: string;
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  examples?: any[];
}

/**
 * MCP Prompt Definition presented to clients.
 */
export interface MCPPromptDefinition {
  name: string;
  description?: string;
  arguments?: PromptArgument[];
  toolset?: string;
  tags?: string[];
  category?: string;
  usage?: string;
  maxTokens?: number;
}

/**
 * A single message in a prompt response.
 */
export interface PromptMessage {
  role: "user" | "assistant";
  content: {
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
  };
}

/**
 * Prompt provider implementation — registers a renderable prompt template.
 */
export interface PromptProvider {
  name: string;
  description?: string;
  arguments?: PromptArgument[];
  toolset?: string;
  tags?: string[];
  category?: string;
  usage?: string;
  maxTokens?: number;
  /** Optional Zod schema for validating prompt arguments before rendering. */
  argumentsSchema?: z.ZodType<any>;
  render: (args?: Record<string, any>) => Promise<PromptMessage[]>;
}

export function toSerializableToolDefinition(tool: Tool): MCPToolDefinition {
  return JSON.parse(JSON.stringify(tool.definition)) as MCPToolDefinition;
}

// ============================================================================
// PLUGIN INTERFACE
// ============================================================================

/**
 * MCP Plugin — bundles tools, resources, and prompts into a single registrable unit.
 *
 * A plugin packages everything an MCP server needs from one domain
 * (e.g. "kraken", "openweather") into a single object that can be
 * registered with one call:
 *
 * ```typescript
 * import { krakenPlugin } from "mcp-plugin-kraken";
 * registerPlugin(krakenPlugin);
 * ```
 */
export interface MCPPlugin {
  /** Unique plugin name (e.g. "kraken", "openweather") */
  name: string;
  /** Plugin version (e.g. "1.0.0") */
  version?: string;
  /** Plugin description */
  description?: string;

  /** Tools provided by this plugin */
  tools?: Tool[];
  /** Resources provided by this plugin */
  resources?: ResourceProvider[];
  /** Prompts provided by this plugin */
  prompts?: PromptProvider[];

  /**
   * Optional async initialization hook.
   * Called during registerPlugin() before tools/resources/prompts are registered.
   * Use for DB connections, API key validation, etc.
   */
  init?: () => Promise<void>;
}
