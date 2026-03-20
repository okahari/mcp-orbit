/**
 * @grembel/mcp-core — Public API
 *
 * Everything a tool package needs to build its own MCP server.
 */

// ── Server ────────────────────────────────────────────────────────────────────
export {
  startServer,
  registerTool,
  executeTool,
  createMCPServer,
  getTool,
  getToolCount,
  getToolDefinitions,
} from "./core/server.js";
export type {ServerConfig, TransportMode} from "./core/server.js";

export {startHttpServer} from "./core/server-http.js";
export {startStdioServer} from "./core/server-stdio.js";

// ── Types ─────────────────────────────────────────────────────────────────────
export type {
  Tool,
  MCPToolResult,
  MCPToolDefinition,
  MCPContent,
  JsonSchema,
  APIProvider,
  ToolBuilderConfig,
  MCPResource,
  ResourceCapabilities,
  ResourceAnnotations,
  ResourceSchema,
  ResourceContent,
  ResourceProvider,
  PromptArgument,
  MCPPromptDefinition,
  PromptMessage,
  PromptProvider,
} from "./core/types.js";
export {toSerializableToolDefinition} from "./core/types.js";

// ── Registries ────────────────────────────────────────────────────────────────
export {resourceRegistry, createAndRegisterResource, unregisterResource} from "./core/resource-registry.js";
export {promptRegistry, createAndRegisterPrompt} from "./core/prompt-registry.js";

// ── URI Templates ─────────────────────────────────────────────────────────────
export {
  parseURITemplate,
  matchURITemplate,
  resolveURITemplate,
  TemplateRegistry,
} from "./core/resource-uri-templates.js";
export type {URITemplate, URIMatch} from "./core/resource-uri-templates.js";

// ── Clients ───────────────────────────────────────────────────────────────────
export {HttpMCPClient} from "./clients/mcp-http.js";
export {StdioMCPClient} from "./clients/mcp-stdio.js";
export type {
  IMcpClient,
  MCPToolSchema,
  MCPToolResponse,
  MCPResourceList,
  MCPResourceContent,
  MCPPrompt,
  MCPPromptArgument,
  MCPPromptList,
  MCPPromptMessage,
  MCPPromptResponse,
  McpServerConfig,
  McpHttpServerConfig,
  McpStdioServerConfig,
} from "./clients/types.js";

// ── Utilities ─────────────────────────────────────────────────────────────────
export {default as logger, createLogger, log, _setForceStdErrMode} from "./utils/logger.js";
export type {Logger, LogLevel} from "./utils/logger.js";

export {zodToMcpJsonSchema, isZodArray, fixAdditionalProperties} from "./utils/zod-to-mcp-schema.js";
export type {McpSchemaOptions} from "./utils/zod-to-mcp-schema.js";

export {HTTPClient, httpClient} from "./utils/http-client.js";
export type {HTTPClientConfig, HTTPClientResponse} from "./utils/http-client.js";

export {dynamicResourceManager, DynamicResourceManager} from "./utils/dynamic-resource-manager.js";
export type {ResourceMetadata, StoreOptions} from "./utils/dynamic-resource-manager.js";

export {getDbPath} from "./utils/db-path.js";

// ── Built-in generic tools ────────────────────────────────────────────────────
export {tool as httpRequestTool} from "./tools/http-request.js";
export {queryCachedResource} from "./tools/resource/query-cached-resource.js";
export {storeCacheResource} from "./tools/resource/store-cache-resource.js";

// ── CLI helpers ───────────────────────────────────────────────────────────────
export {parseArgs, applyPreInit} from "./cli.js";
