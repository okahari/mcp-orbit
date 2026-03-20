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
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
export class HttpMCPClient {
    clientCache = new Map();
    connectionPromises = new Map();
    serverConfig;
    // Event handlers (exposed from underlying MCP SDK Client)
    onerror;
    onclose;
    constructor(serverConfig) {
        this.serverConfig = serverConfig;
    }
    // ============================================================================
    // TOOLS
    // ============================================================================
    async listTools(timeoutMs = 15000) {
        const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
        const resp = (await client.listTools({}, { timeout: timeoutMs }));
        const tools = Array.isArray(resp?.tools)
            ? resp.tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                input_schema: tool.input_schema ?? tool.inputSchema ?? { type: "object", properties: {} },
                tags: tool.tags ?? tool._meta?.tags,
            }))
            : [];
        return { tools };
    }
    async callTool(toolName, args, timeoutMs = 15000) {
        const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
        const response = (await client.callTool({
            name: toolName,
            arguments: args,
        }, undefined, { timeout: timeoutMs }));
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
    async listResources(timeoutMs = 15000) {
        const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
        const response = (await client.listResources({}, { timeout: timeoutMs }));
        return {
            resources: response.resources || [],
        };
    }
    async readResource(uri, timeoutMs = 15000) {
        const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
        const response = (await client.readResource({ uri }, { timeout: timeoutMs }));
        return {
            contents: response.contents || [],
        };
    }
    // ============================================================================
    // PROMPTS
    // ============================================================================
    async listPrompts(timeoutMs = 15000) {
        const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
        const response = (await client.listPrompts({}, { timeout: timeoutMs }));
        return {
            prompts: response.prompts || [],
        };
    }
    async getPrompt(name, args, timeoutMs = 15000) {
        const client = await this.getOrCreateClient(this.serverConfig, timeoutMs);
        const response = (await client.getPrompt({ name, arguments: args }, { timeout: timeoutMs }));
        return {
            messages: response.messages || [],
        };
    }
    // ============================================================================
    // PRIVATE HELPERS
    // ============================================================================
    async createClient(server, timeoutMs) {
        const client = new Client({ name: "grembel-mcp-client", version: "1.0.0" });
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
        await client.connect(transport, { timeout: timeoutMs });
        return client;
    }
    async getOrCreateClient(server, timeoutMs) {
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
    getServerKey(config) {
        return `streamable-http:${config.url}`;
    }
    async close() {
        const closePromises = Array.from(this.clientCache.values()).map((client) => client.close().catch(() => undefined));
        this.clientCache.clear();
        this.connectionPromises.clear();
        await Promise.all(closePromises);
    }
}
//# sourceMappingURL=mcp-http.js.map