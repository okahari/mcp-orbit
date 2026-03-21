import {Server} from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import {inspect} from "node:util";
import { z } from "zod";
import {resourceRegistry} from "./resource-registry.js";
import {promptRegistry} from "./prompt-registry.js";
import {startHttpServer} from "./server-http.js";
import {startStdioServer} from "./server-stdio.js";
import logger from "../utils/logger.js";
import {isZodArray} from "../utils/zod-to-mcp-schema.js";
import type {Tool, MCPToolResult, MCPToolDefinition, MCPPlugin} from "./types.js";
import {createAndRegisterResource} from "./resource-registry.js";
import {createAndRegisterPrompt} from "./prompt-registry.js";

const serverLogger = logger.child("server");
const toolLogger = logger.child("tools");
const DEFAULT_HTTP_PORT = 3333;
const DEFAULT_HTTP_HOST = "0.0.0.0";
const MAX_PREVIEW = 160;

export type TransportMode = "stdio" | "http";
export interface ServerConfig {
  mode: TransportMode;
  httpPort?: number;
  httpHost?: string;
  tools?: Tool[];
  plugins?: MCPPlugin[];
  serverName?: string;
  serverVersion?: string;
}

const toolRegistry = new Map<string, Tool>();

export function registerTool(tool: Tool): void {
  if (toolRegistry.has(tool.definition.name)) {
    toolLogger.warn(`Tool '${tool.definition.name}' already registered, overwriting.`);
  }
  toolRegistry.set(tool.definition.name, tool);
}

/**
 * Register an entire plugin (tools + resources + prompts) in one call.
 *
 * ```typescript
 * import { krakenPlugin } from "mcp-plugin-kraken";
 * await registerPlugin(krakenPlugin);
 * ```
 */
export async function registerPlugin(plugin: MCPPlugin): Promise<void> {
  const pluginLogger = serverLogger.child(plugin.name);

  if (plugin.init) {
    pluginLogger.info("Initializing plugin...");
    await plugin.init();
  }

  const toolCount = plugin.tools?.length ?? 0;
  const resourceCount = plugin.resources?.length ?? 0;
  const promptCount = plugin.prompts?.length ?? 0;

  plugin.tools?.forEach((tool) => registerTool(tool));
  plugin.resources?.forEach((resource) => createAndRegisterResource(resource));
  plugin.prompts?.forEach((prompt) => createAndRegisterPrompt(prompt));

  pluginLogger.info(
    `Plugin registered: ${toolCount} tools, ${resourceCount} resources, ${promptCount} prompts`,
  );
}

export function getTool(name: string): Tool | undefined {
  return toolRegistry.get(name);
}

export function getToolDefinitions(): MCPToolDefinition[] {
  return Array.from(toolRegistry.values()).map((tool) => {
    const def = tool.definition;
    // Inject tags into _meta so they survive MCP SDK's Zod stripping
    if (def.tags && def.tags.length > 0) {
      return {...def, _meta: {...(def as any)._meta, tags: def.tags}};
    }
    return def;
  });
}

export function getToolCount(): number {
  return toolRegistry.size;
}

// Helpers
const getErrorMsg = (err: unknown) => (err instanceof Error ? `${err.name}: ${err.message}` : String(err));

const truncate = (text: string, maxLen: number) => (text.length <= maxLen ? text : `${text.slice(0, maxLen - 3)}...`);

const formatArgsPreview = (args: unknown): string => {
  try {
    const sanitized = JSON.parse(JSON.stringify(args));
    const preview = inspect(sanitized, {
      depth: 2,
      breakLength: 80,
      maxArrayLength: 10,
      maxStringLength: 120,
      colors: false,
    });
    return truncate(preview, MAX_PREVIEW).replace(/\s+/g, " ").trim();
  } catch {
    return "[unprintable arguments]";
  }
};

const formatResultSummary = (result: MCPToolResult): string => {
  const parts: string[] = [result.isError ? "error" : "ok"];

  if (Array.isArray(result.content) && result.content.length > 0) {
    const firstContent = result.content[0];
    if (firstContent?.type === "text" && typeof firstContent.text === "string") {
      parts.push(`text="${truncate(firstContent.text.trim(), MAX_PREVIEW)}"`);
    } else {
      const types = [...new Set(result.content.map((c) => c.type))];
      parts.push(`contentTypes=[${types.join(",")}]`);
    }
  } else {
    parts.push("content=none");
  }

  const structured = (result as any).structuredContent;
  if (structured !== undefined) {
    if (Array.isArray(structured)) {
      parts.push(`structured=array(len=${structured.length})`);
    } else if (structured && typeof structured === "object") {
      const keys = Object.keys(structured).slice(0, 4);
      const hasMore = Object.keys(structured).length > keys.length ? "..." : "";
      parts.push(`structuredKeys=[${keys.join(",")}${hasMore}]`);
    } else {
      parts.push(`structured=${typeof structured}`);
    }
  }

  return parts.join(" | ");
};

const getRuntimeInputSchema = (tool: Tool): z.ZodType<any> => {
  if (!tool.runtimeInputSchema) {
    throw new Error(`Tool '${tool.definition.name}' has no runtimeInputSchema configured`);
  }
  return tool.runtimeInputSchema;
};

const getRuntimeOutputSchema = (tool: Tool): z.ZodType<any> | undefined => tool.runtimeOutputSchema;

export async function executeTool(name: string, args: unknown): Promise<MCPToolResult> {
  const tool = getTool(name);
  if (!tool) throw new Error(`Unknown tool: ${name}`);

  const logPrefix = `[tool] ${name}`;
  const start = Date.now();

  toolLogger.info(`🔧 TOOL CALL: ${name} | args=${formatArgsPreview(args)}`);

  let validatedArgs: unknown;
  try {
    validatedArgs = getRuntimeInputSchema(tool).parse(args);
  } catch (error) {
    const duration = Date.now() - start;
    toolLogger.error(`${logPrefix} validation failed (${duration}ms): ${getErrorMsg(error)}`);
    throw error;
  }

  let result: MCPToolResult;
  try {
    result = await tool.execute(validatedArgs);
  } catch (error) {
    const duration = Date.now() - start;
    toolLogger.error(`${logPrefix} execution failed (${duration}ms): ${getErrorMsg(error)}`);
    throw error;
  }

  const duration = Date.now() - start;
  toolLogger.info(`✅ TOOL COMPLETED: ${name} | ${duration}ms | status=${result.isError ? "ERROR" : "OK"}`);
  return result;
}

export function createMCPServer(name = "mcp-orbit", version = "1.0.0"): Server {
  const server = new Server(
    {
      name,
      version,
    },
    {
      capabilities: {
        tools: {},
        resources: {listChanged: true},
        prompts: {},
      },
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    try {
      const definitions = getToolDefinitions();
      return {
        tools: definitions,
      };
    } catch (error) {
      serverLogger.error("Error getting tool definitions:", getErrorMsg(error));
      throw error; // Re-throw to ensure the client receives an error response
    }
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const {name, arguments: args} = request.params;
    try {
      const result = await executeTool(name, args);
      const tool = getTool(name);
      const runtimeOutputSchema = tool ? getRuntimeOutputSchema(tool) : undefined;

      // Automatically wrap array outputs to match the schema transformation
      if (runtimeOutputSchema && isZodArray(runtimeOutputSchema) && result.structuredContent) {
        result.structuredContent = { result: result.structuredContent };
      }

      return {
        content: result.content,
        structuredContent: (result as any).structuredContent,
        _meta: (result as any)._meta,
        isError: result.isError,
      };
    } catch (error) {
      return {
        isError: true,
        content: [{type: "text" as const, text: `Tool execution failed: ${getErrorMsg(error)}`}],
      };
    }
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: resourceRegistry.listDefinitions(),
  }));

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    try {
      return await resourceRegistry.read(request.params.uri);
    } catch (error) {
      throw new Error(`Failed to read resource: ${getErrorMsg(error)}`);
    }
  });

  server.setRequestHandler(ListPromptsRequestSchema, async () => ({
    prompts: promptRegistry.listDefinitions(),
  }));

  server.setRequestHandler(GetPromptRequestSchema, async (request) => {
    const {name, arguments: args} = request.params;
    try {
      return await promptRegistry.get(name, args);
    } catch (error) {
      throw new Error(`Failed to get prompt: ${getErrorMsg(error)}`);
    }
  });

  return server;
}

function logSecurityStatus(): void {
  const status = process.env.MCP_ORBIT_API_KEY
    ? "   Auth: ✓ API Key authentication enabled"
    : "   Auth: ✗ No MCP_ORBIT_API_KEY set — server accepts all requests (development mode).";
  const logger = process.env.MCP_ORBIT_API_KEY ? serverLogger.info : serverLogger.warn;
  logger(status);
}

function logServerStats(): void {
  const toolNames = getToolDefinitions()
    .map((t) => t.name)
    .join(", ");
  const resourceUris = resourceRegistry
    .listDefinitions()
    .map((r) => r.uri)
    .join(", ");
  const promptNames = promptRegistry
    .listDefinitions()
    .map((p) => p.name)
    .join(", ");

  serverLogger.info(`   Tools:     ${getToolCount()} (${toolNames})`);
  serverLogger.info(`   Resources: ${resourceRegistry.count} (${resourceUris})`);
  serverLogger.info(`   Prompts:   ${promptRegistry.count} (${promptNames})`);
}

export async function startServer(config: ServerConfig): Promise<void> {
  // Auto-redirect logs to stderr in stdio mode (prevents JSON-RPC stream corruption)
  if (config.mode === "stdio") {
    const {_setForceStdErrMode} = await import("../utils/logger.js");
    _setForceStdErrMode(true);
  }

  config.tools?.forEach((tool) => registerTool(tool));

  // Register plugins (tools + resources + prompts in one call)
  if (config.plugins) {
    for (const plugin of config.plugins) {
      await registerPlugin(plugin);
    }
  }

  const mcpServer = createMCPServer(config.serverName, config.serverVersion);
  const {mode, httpPort = DEFAULT_HTTP_PORT, httpHost = DEFAULT_HTTP_HOST} = config;

  if (mode === "http") {
    await startHttpServer(httpPort, httpHost, mcpServer, logSecurityStatus, logServerStats);
  } else {
    await startStdioServer(mcpServer, logServerStats);
  }
}
