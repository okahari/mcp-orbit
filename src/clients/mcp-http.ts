/**
 * HTTP MCP Client (Protocol 2025-03-26)
 *
 * Modern MCP client using StreamableHTTPClientTransport
 * Features:
 * - Session management with automatic reconnection
 * - Bearer token authentication via custom headers
 * - Type-safe tool execution
 * - Resource & Prompt management
 * - Connection pooling & caching
 *
 * Based on MCP SDK:
 * @see @modelcontextprotocol/sdk/client/streamableHttp
 */

import {Client} from "@modelcontextprotocol/sdk/client/index.js";
import {StreamableHTTPClientTransport} from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type {
  McpHttpServerConfig,
  MCPToolSchema,
  MCPToolResponse,
  MCPResourceList,
  MCPResourceContent,
  MCPPromptList,
  MCPPromptResponse,
  IMcpClient,
} from "./types.js";

export class HttpMCPClient implements IMcpClient {
  private clientCache = new Map<string, Client>();
  private connectionPromises = new Map<string, Promise<Client>>();
  private readonly serverConfig: McpHttpServerConfig;

  // Event handlers (exposed from underlying MCP SDK Client)
  public onerror?: (error: Error) => void;
  public onclose?: () => void;

  constructor(serverConfig: McpHttpServerConfig) {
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

  private async createClient(server: McpHttpServerConfig, timeoutMs: number): Promise<Client> {
    const client = new Client({name: "grembel-mcp-client", version: "1.0.0"});

    // Wire up event handlers from SDK Client to our wrapper
    client.onerror = (error) => {
      this.onerror?.(error);
    };

    client.onclose = () => {
      this.onclose?.();
    };

    const baseUrl = new URL(server.url);

    // Create Streamable HTTP transport with optional authentication
    const transport = new StreamableHTTPClientTransport(baseUrl, {
      // Add custom headers (e.g., Authorization) to all requests
      requestInit: server.headers
        ? {
            headers: server.headers,
          }
        : undefined,
    });

    await client.connect(transport, {timeout: timeoutMs} as any);
    return client;
  }

  private async getOrCreateClient(server: McpHttpServerConfig, timeoutMs: number): Promise<Client> {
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

  private getServerKey(config: McpHttpServerConfig): string {
    return `streamable-http:${config.url}`;
  }

  async close(): Promise<void> {
    const closePromises = Array.from(this.clientCache.values()).map((client) => client.close().catch(() => undefined));
    this.clientCache.clear();
    this.connectionPromises.clear();
    await Promise.all(closePromises);
  }
}
