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
import type { McpHttpServerConfig, MCPToolSchema, MCPToolResponse, MCPResourceList, MCPResourceContent, MCPPromptList, MCPPromptResponse, IMcpClient } from "./types.js";
export declare class HttpMCPClient implements IMcpClient {
    private clientCache;
    private connectionPromises;
    private readonly serverConfig;
    onerror?: (error: Error) => void;
    onclose?: () => void;
    constructor(serverConfig: McpHttpServerConfig);
    listTools(timeoutMs?: number): Promise<{
        tools: MCPToolSchema[];
    }>;
    callTool(toolName: string, args: Record<string, any>, timeoutMs?: number): Promise<MCPToolResponse>;
    listResources(timeoutMs?: number): Promise<MCPResourceList>;
    readResource(uri: string, timeoutMs?: number): Promise<MCPResourceContent>;
    listPrompts(timeoutMs?: number): Promise<MCPPromptList>;
    getPrompt(name: string, args?: Record<string, any>, timeoutMs?: number): Promise<MCPPromptResponse>;
    private createClient;
    private getOrCreateClient;
    private getServerKey;
    close(): Promise<void>;
}
//# sourceMappingURL=mcp-http.d.ts.map