/**
 * MCP Client Types & Interfaces
 *
 * Shared types for grembel-mcp-server clients
 * Used by both real clients and mock clients
 */

// ============================================================================
// SERVER CONFIGURATION
// ============================================================================

export interface McpStdioServerConfig {
  command: string;
  args?: string[];
  env?: Record<string, string>;
  cwd?: string;
}

export interface McpHttpServerConfig {
  url: string;
  headers?: Record<string, string>;
  timeout?: number;
}

export type McpServerConfig = McpStdioServerConfig | McpHttpServerConfig;

// ============================================================================
// TOOLS
// ============================================================================

export interface MCPToolSchema {
  name: string;
  description?: string;
  input_schema: {
    type: "object";
    properties?: Record<string, any>;
    required?: string[];
    [key: string]: any;
  };
  tags?: string[]; // Classification tags (filtered by the workflow, not forwarded to the LLM)
}

export interface MCPToolResponse {
  content: MCPContent[];
  isError?: boolean;
  structuredContent?: unknown;
  _meta?: {
    resourceUri?: string;
    cached?: boolean;
    size?: number;
    cacheExpiry?: number;
    toolName?: string;
  };
}

export interface MCPContent {
  type: "text" | "image" | "resource";
  text?: string;
  data?: string;
  mimeType?: string;
}

// ============================================================================
// RESOURCES
// ============================================================================

export interface MCPResource {
  uri: string;
  name: string;
  description?: string;
  title?: string;
  mimeType?: string;
  toolset?: string;
  scope?: string;
}

export interface MCPResourceList {
  resources: MCPResource[];
}

export interface MCPResourceContent {
  contents: Array<{
    uri: string;
    text?: string;
    blob?: string;
  }>;
}

// ============================================================================
// PROMPTS
// ============================================================================

export interface MCPPromptArgument {
  name: string;
  description?: string;
  required?: boolean;
  type?: "string" | "number" | "boolean" | "array" | "object";
}

export interface MCPPrompt {
  name: string;
  description?: string;
  arguments?: MCPPromptArgument[];
}

export interface MCPPromptList {
  prompts: MCPPrompt[];
}

export interface MCPPromptMessage {
  role: "user" | "assistant";
  content: {
    type: "text" | "image" | "resource";
    text?: string;
    data?: string;
    mimeType?: string;
  };
}

export interface MCPPromptResponse {
  messages: MCPPromptMessage[];
}

// ============================================================================
// CLIENT INTERFACE
// ============================================================================

export interface IMcpClient {
  listTools(timeoutMs?: number): Promise<{tools: MCPToolSchema[]}>;
  callTool(toolName: string, args: Record<string, any>, timeoutMs?: number): Promise<MCPToolResponse>;
  listResources(timeoutMs?: number): Promise<MCPResourceList>;
  readResource(uri: string, timeoutMs?: number): Promise<MCPResourceContent>;
  listPrompts(timeoutMs?: number): Promise<MCPPromptList>;
  getPrompt(name: string, args?: Record<string, any>, timeoutMs?: number): Promise<MCPPromptResponse>;
  close(): Promise<void>;
}
