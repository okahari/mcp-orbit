/**
 * Stdio MCP Client
 *
 * Client for connecting to MCP servers via stdio (local child process)
 * Features:
 * - Client caching & connection pooling
 * - Type-safe tool execution
 * - Resource & Prompt management
 */
import type { McpStdioServerConfig, MCPToolSchema, MCPToolResponse, MCPResourceList, MCPResourceContent, MCPPromptList, MCPPromptResponse, IMcpClient } from "./types.js";
export declare class StdioMCPClient implements IMcpClient {
    private clientCache;
    private connectionPromises;
    private readonly serverConfig;
    onerror?: (error: Error) => void;
    onclose?: () => void;
    constructor(serverConfig: McpStdioServerConfig);
    listTools(timeoutMs?: number): Promise<{
        tools: MCPToolSchema[];
    }>;
    callTool(toolName: string, args: Record<string, any>, timeoutMs?: number): Promise<MCPToolResponse>;
    listResources(timeoutMs?: number): Promise<MCPResourceList>;
    readResource(uri: string, timeoutMs?: number): Promise<MCPResourceContent>;
    listPrompts(timeoutMs?: number): Promise<MCPPromptList>;
    getPrompt(name: string, args?: Record<string, any>, timeoutMs?: number): Promise<MCPPromptResponse>;
    /**
     * Resolve environment variable placeholders like ${VAR_NAME}
     * @param value - String that may contain placeholders
     * @param env - Current environment variables to resolve from
     * @returns Resolved string with placeholders replaced
     */
    private resolveEnvPlaceholders;
    private createClient;
    private getOrCreateClient;
    private getServerKey;
    close(): Promise<void>;
}
//# sourceMappingURL=mcp-stdio.d.ts.map