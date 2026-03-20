/**
 * CLI Helpers — shared by all grembel-mcp-* packages
 *
 * parseArgs():    Reads --stdio / --http / --http-port / --http-host from argv
 *                 and PORT / MCP_HTTP_HOST from env.
 *
 * applyPreInit(): Forces logger output to stderr when running in stdio mode
 *                 (so log lines don't corrupt the JSON-RPC stream on stdout).
 */
import { _setForceStdErrMode } from "./utils/logger.js";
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
export function parseArgs() {
    const args = process.argv.slice(2);
    let mode = process.env.PORT ? "http" : "stdio";
    let httpPort = process.env.PORT ? parseInt(process.env.PORT, 10) : undefined;
    let httpHost = process.env.MCP_HTTP_HOST || "0.0.0.0";
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "--http") {
            mode = "http";
        }
        else if (arg === "--stdio") {
            mode = "stdio";
        }
        else if (arg.startsWith("--http-port=")) {
            httpPort = parseInt(arg.split("=")[1] || "", 10);
            mode = "http";
        }
        else if (arg === "--http-port") {
            httpPort = parseInt(args[++i] || "", 10);
            mode = "http";
        }
        else if (arg.startsWith("--http-host=")) {
            httpHost = arg.split("=")[1];
            mode = "http";
        }
        else if (arg === "--http-host") {
            httpHost = args[++i];
            mode = "http";
        }
    }
    if (mode === "http" && (!httpPort || isNaN(httpPort))) {
        httpPort = 3333;
    }
    return { mode, httpPort, httpHost };
}
/**
 * Must be called before any logging or server start.
 * Redirects logger output to stderr in stdio mode so log lines
 * don't pollute the JSON-RPC stream on stdout.
 */
export function applyPreInit(config) {
    if (config.mode === "stdio") {
        _setForceStdErrMode(true);
    }
}
//# sourceMappingURL=cli.js.map