/**
 * HTTP Server Transport (Protocol 2025-03-26)
 *
 * Modern MCP server implementation using StreamableHTTPServerTransport
 * - Session management with transport reuse
 * - Support for GET/POST/DELETE methods
 * - Optional resumability with event store
 * - Bearer token authentication
 * - Health check endpoint
 *
 * Based on MCP SDK official examples
 */
import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
export declare function startHttpServer(port: number, host: string, mcpServer: Server, logSecurityStatus: () => void, logServerStats: () => void): Promise<void>;
//# sourceMappingURL=server-http.d.ts.map