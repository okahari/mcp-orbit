/**
 * Stdio MCP Client
 *
 * Client for connecting to MCP servers via stdio (local child process)
 * Features:
 * - Client caching & connection pooling
 * - Type-safe tool execution
 * - Resource & Prompt management
 */

import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StdioClientTransport} from "@modelcontextprotocol/sdk/client/stdio.js";
import type {
  McpStdioServerConfig,
  MCPToolSchema,
  MCPToolResponse,
  MCPResourceList,
  MCPResourceContent,
  MCPPromptList,
  MCPPromptResponse,
  IMcpClient,
} from "./types.js";

export class StdioMCPClient implements IMcpClient {
  private clientCache = new Map<string, Client>();
  private connectionPromises = new Map<string, Promise<Client>>();
  private readonly serverConfig: McpStdioServerConfig;

  // Event handlers (exposed from underlying MCP SDK Client)
  public onerror?: (error: Error) => void;
  public onclose?: () => void;

  constructor(serverConfig: McpStdioServerConfig) {
    this.serverConfig = serverConfig;
  }

  // ============================================================================
  // TOOLS
  // ============================================================================

  async listTools(timeoutMs = 15000): Promise<{tools: MCPToolSchema[]}> {
    const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
    const resp = (await client.listTools({}, {timeout: timeoutMs} as any)) as any;

    const tools: MCPToolSchema[] = Array.isArray(resp?.tools)
      ? resp.tools.map((tool: any) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.input_schema ?? tool.inputSchema ?? {type: "object", properties: {}},
          tags: tool.tags ?? tool._meta?.tags,
        }))
      : [];

    return {tools};
  }

  async callTool(toolName: string, args: Record<string, any>, timeoutMs = 15000): Promise<MCPToolResponse> {
    const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);

    const response = (await client.callTool(
      {
        name: toolName,
        arguments: args,
      },
      undefined,
      {timeout: timeoutMs} as any,
    )) as any;

    return {
      content: Array.isArray(response?.content) ? response.content : [],
      isError: response?.isError ?? false,
      structuredContent: response?.structuredContent,
      _meta: response?._meta,
    };
  }

  // ============================================================================
  // RESOURCES
  // ============================================================================

  async listResources(timeoutMs = 15000): Promise<MCPResourceList> {
    const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
    const response = (await client.listResources({}, {timeout: timeoutMs} as any)) as any;
    return {
      resources: response.resources || [],
    };
  }

  async readResource(uri: string, timeoutMs = 15000): Promise<MCPResourceContent> {
    const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
    const response = (await client.readResource({uri}, {timeout: timeoutMs} as any)) as any;
    return {
      contents: response.contents || [],
    };
  }

  // ============================================================================
  // PROMPTS
  // ============================================================================

  async listPrompts(timeoutMs = 15000): Promise<MCPPromptList> {
    const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
    const response = (await client.listPrompts({}, {timeout: timeoutMs} as any)) as any;
    return {
      prompts: response.prompts || [],
    };
  }

  async getPrompt(name: string, args?: Record<string, any>, timeoutMs = 15000): Promise<MCPPromptResponse> {
    const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
    const response = (await client.getPrompt({name, arguments: args}, {timeout: timeoutMs} as any)) as any;
    return {
      messages: response.messages || [],
    };
  }

  // ============================================================================
  // PRIVATE HELPERS
  // ============================================================================

  /**
   * Resolve environment variable placeholders like ${VAR_NAME}
   * @param value - String that may contain placeholders
   * @param env - Current environment variables to resolve from
   * @returns Resolved string with placeholders replaced
   */
  private resolveEnvPlaceholders(value: string, env: Record<string, string>): string {
    return value.replace(/\$\{([^}]+)\}/g, (match, varName) => {
      return env[varName] || match; // Replace with env value or keep placeholder if not found
    });
  }

  private async createClient(server: McpStdioServerConfig, timeoutMs: number): Promise<Client> {
    const client = new Client({name: "grembel-mcp-client", version: "1.0.0"});

    // Wire up event handlers from SDK Client to our wrapper
    client.onerror = (error) => {
      this.onerror?.(error);
    };

    client.onclose = () => {
      this.onclose?.();
    };

    // Build env: start with current process.env, then overlay server.env
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(process.env)) {
      if (value !== undefined) {
        env[key] = value;
      }
    }

    // Resolve placeholders in server.env values
    if (server.env) {
      for (const [key, value] of Object.entries(server.env)) {
        env[key] = this.resolveEnvPlaceholders(value, env);
      }
    }

    const transport = new StdioClientTransport({
      command: server.command,
      args: server.args,
      env,
      cwd: server.cwd,
      stderr: "pipe", // Use "pipe" instead of "inherit" for proper error event handling
    });
    await client.connect(transport, {timeout: timeoutMs} as any);
    return client;
  }

  private async getOrCreateClient(server: McpStdioServerConfig, timeoutMs: number): Promise<Client> {
    const key = this.getServerKey(server);

    const existing = this.clientCache.get(key);
    if (existing) {
      return existing;
    }

    const pending = this.connectionPromises.get(key);
    if (pending !== undefined) {
      return pending;
    }

    const connectPromise = this.createClient(server, timeoutMs)
      .then((client) => {
        this.connectionPromises.delete(key);
        this.clientCache.set(key, client);
        return client;
      })
      .catch((error) => {
        this.connectionPromises.delete(key);
        throw error;
      });

    this.connectionPromises.set(key, connectPromise);
    return connectPromise;
  }

  private getServerKey(config: McpStdioServerConfig): string {
    return `stdio:${config.command}:${config.args?.join(",")}`;
  }

  async close(): Promise<void> {
    const closePromises = Array.from(this.clientCache.values()).map((client) => client.close().catch(() => undefined));
    this.clientCache.clear();
    this.connectionPromises.clear();
    await Promise.all(closePromises);
  }
}
