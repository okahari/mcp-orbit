/**
 * Stdio Server Transport
 *
 * Handles stdio transport for MCP server (Claude Desktop, CLI clients)
 */
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import logger from "../utils/logger.js";
const serverLogger = logger.child("server");
export async function startStdioServer(mcpServer, logServerStats) {
    const transport = new StdioServerTransport();
    await mcpServer.connect(transport);
    serverLogger.info("MCP Server ready (stdio transport)");
    logServerStats();
}
//# sourceMappingURL=server-stdio.js.map