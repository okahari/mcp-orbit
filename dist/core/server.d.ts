import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import type { Tool, MCPToolResult, MCPToolDefinition } from "./types.js";
export type TransportMode = "stdio" | "http";
export interface ServerConfig {
    mode: TransportMode;
    httpPort?: number;
    httpHost?: string;
    tools?: Tool[];
    serverName?: string;
    serverVersion?: string;
}
export declare function registerTool(tool: Tool): void;
export declare function getTool(name: string): Tool | undefined;
export declare function getToolDefinitions(): MCPToolDefinition[];
export declare function getToolCount(): number;
export declare function executeTool(name: string, args: unknown): Promise<MCPToolResult>;
export declare function createMCPServer(name?: string, version?: string): Server;
export declare function startServer(config: ServerConfig): Promise<void>;
//# sourceMappingURL=server.d.ts.map