/**
 * CLI Helpers — shared by all grembel-mcp-* packages
 *
 * parseArgs():    Reads --stdio / --http / --http-port / --http-host from argv
 *                 and PORT / MCP_HTTP_HOST from env.
 *
 * applyPreInit(): Forces logger output to stderr when running in stdio mode
 *                 (so log lines don't corrupt the JSON-RPC stream on stdout).
 */
import type { ServerConfig } from "./core/server.js";
/**
 * Parse command line arguments into a ServerConfig.
 *
 * Examples:
 *   node index.js                              → stdio (default, unless PORT is set)
 *   node index.js --stdio                      → stdio (explicit)
 *   node index.js --http                       → HTTP on 0.0.0.0:3333 (or PORT)
 *   node index.js --http --http-port=8080      → HTTP on 0.0.0.0:8080
 *   node index.js --http --http-host=127.0.0.1 → HTTP on 127.0.0.1:3333
 *
 * Environment variables:
 *   PORT           → auto-enables HTTP mode (Render/Cloud standard)
 *   MCP_HTTP_HOST  → override host binding (default 0.0.0.0)
 */
export declare function parseArgs(): ServerConfig;
/**
 * Must be called before any logging or server start.
 * Redirects logger output to stderr in stdio mode so log lines
 * don't pollute the JSON-RPC stream on stdout.
 */
export declare function applyPreInit(config: ServerConfig): void;
//# sourceMappingURL=cli.d.ts.map