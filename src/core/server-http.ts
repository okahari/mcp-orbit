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

import {createServer, IncomingMessage, ServerResponse} from "node:http";
import {randomUUID} from "node:crypto";
import {StreamableHTTPServerTransport} from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {isInitializeRequest} from "@modelcontextprotocol/sdk/types.js";
import type {Server} from "@modelcontextprotocol/sdk/server/index.js";
import logger from "../utils/logger.js";

const serverLogger = logger.child("server-http2");

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

interface TransportMap {
  [sessionId: string]: StreamableHTTPServerTransport;
}

interface RequestContext {
  requestId: string;
  startTime: number;
  clientIp: string;
  userAgent: string;
  method: string;
  url: string;
}

interface AuthResult {
  authenticated: boolean;
  reason?: string;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

const HEALTH_ENDPOINTS = ["/health"] as const;
const MCP_ENDPOINT = "/mcp";

// ============================================================================
// REQUEST CONTEXT & LOGGING
// ============================================================================

function createRequestContext(req: IncomingMessage): RequestContext {
  return {
    requestId: `${Date.now()}-${Math.random().toString(36).substring(7)}`,
    startTime: Date.now(),
    clientIp: req.socket.remoteAddress || "unknown",
    userAgent: req.headers["user-agent"] || "unknown",
    method: req.method || "UNKNOWN",
    url: req.url || "/",
  };
}

function logRequest(context: RequestContext, sessionId?: string): void {
  serverLogger.debug("HTTP request", {
    requestId: context.requestId,
    method: context.method,
    url: context.url,
    sessionId,
    ip: context.clientIp,
  });
}

function logResponse(statusCode: number, context: RequestContext, message?: string): void {
  const duration = Date.now() - context.startTime;
  const logData = {
    requestId: context.requestId,
    statusCode,
    duration: `${duration}ms`,
    message,
  };

  if (statusCode >= 400) {
    serverLogger.warn("HTTP response (error)", logData);
  } else {
    serverLogger.debug("HTTP response (success)", logData);
  }
}

// ============================================================================
// RESPONSE HELPERS
// ============================================================================

function sendJsonResponse(
  res: ServerResponse,
  statusCode: number,
  data: Record<string, unknown>,
  context: RequestContext,
): void {
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(data));

  logResponse(statusCode, context, JSON.stringify(data).substring(0, 100));
}

function sendJsonRpcError(
  res: ServerResponse,
  statusCode: number,
  code: number,
  message: string,
  context: RequestContext,
): void {
  sendJsonResponse(
    res,
    statusCode,
    {
      jsonrpc: "2.0",
      error: {code, message},
      id: null,
    },
    context,
  );
}

// ============================================================================
// AUTHENTICATION
// ============================================================================

function checkAuthentication(req: IncomingMessage): AuthResult {
  const apiKey = process.env.GREMBEL_MCP_API_KEY;

  // No API key configured = no auth required (development mode)
  if (!apiKey) {
    return {authenticated: true};
  }

  const authHeader = req.headers["authorization"];
  const expectedAuth = `Bearer ${apiKey}`;

  if (!authHeader) {
    return {
      authenticated: false,
      reason: "No Authorization header provided",
    };
  }

  if (authHeader !== expectedAuth) {
    return {
      authenticated: false,
      reason: "Invalid API key",
    };
  }

  return {authenticated: true};
}

// ============================================================================
// REQUEST HANDLERS
// ============================================================================

function isHealthCheckRequest(req: IncomingMessage): boolean {
  return req.method === "GET" && HEALTH_ENDPOINTS.includes(req.url as any);
}

function handleHealthCheck(res: ServerResponse, context: RequestContext): void {
  sendJsonResponse(
    res,
    200,
    {
      status: "ok",
      service: "grembel-mcp-server",
      transport: "streamable-http",
      protocol: "2025-03-26",
      timestamp: Date.now(),
      uptime: process.uptime(),
    },
    context,
  );
}

async function handleMCPRequest(
  req: IncomingMessage,
  res: ServerResponse,
  context: RequestContext,
  mcpServer: Server,
  transports: TransportMap,
): Promise<void> {
  // 1. Check authentication for MCP requests
  const authResult = checkAuthentication(req);
  if (!authResult.authenticated) {
    serverLogger.warn("Unauthorized MCP request", {
      requestId: context.requestId,
      ip: context.clientIp,
      reason: authResult.reason,
    });

    sendJsonRpcError(res, 401, -32000, `Unauthorized: ${authResult.reason}`, context);
    return;
  }

  // 2. Read and parse request body
  const bodyBuffer = await readRequestBody(req);
  let parsedBody: unknown;
  try {
    parsedBody = bodyBuffer.length > 0 ? JSON.parse(bodyBuffer.toString("utf8")) : undefined;
  } catch (parseError) {
    serverLogger.error("Failed to parse JSON", {
      requestId: context.requestId,
      error: parseError instanceof Error ? parseError.message : String(parseError),
    });
    sendJsonRpcError(res, 400, -32700, "Parse error: Invalid JSON", context);
    return;
  }

  // 3. Get or create transport (SDK pattern)
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  let transport: StreamableHTTPServerTransport;

  logRequest(context, sessionId);

  if (sessionId && transports[sessionId]) {
    // Reuse existing transport
    transport = transports[sessionId];
    serverLogger.debug("Reusing existing transport", {
      requestId: context.requestId,
      sessionId,
    });
  } else if (!sessionId && req.method === "POST" && isInitializeRequest(parsedBody)) {
    // Create new transport for initialization request
    serverLogger.info("Creating new transport (initialize request)", {
      requestId: context.requestId,
    });

    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      enableJsonResponse: true,
      onsessioninitialized: (newSessionId) => {
        serverLogger.info("Session initialized", {
          requestId: context.requestId,
          sessionId: newSessionId,
        });
        transports[newSessionId] = transport;
      },
    });

    // Set up close handler for cleanup
    transport.onclose = () => {
      const sid = transport.sessionId;
      if (sid && transports[sid]) {
        serverLogger.info("Transport closed, cleaning up session", {sessionId: sid});
        delete transports[sid];
      }
    };

    // Connect transport to MCP server
    await mcpServer.connect(transport);
  } else {
    // Invalid request - no session ID or not an initialization request
    serverLogger.warn("Invalid request: no session ID and not an initialize request", {
      requestId: context.requestId,
      method: req.method,
      hasSessionId: !!sessionId,
      isInitialize: isInitializeRequest(parsedBody),
    });

    sendJsonRpcError(res, 400, -32000, "Bad Request: No valid session ID provided or not an initialize request", context);
    return;
  }

  // 4. Handle request with transport
  try {
    await transport.handleRequest(req, res, parsedBody);

    // Log method if available
    const mcpMethod = (parsedBody as any)?.method;
    logResponse(res.statusCode || 200, context, `mcp:${mcpMethod || "unknown"}`);
  } catch (error) {
    serverLogger.error("Transport handleRequest failed", {
      requestId: context.requestId,
      sessionId: transport.sessionId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    if (!res.headersSent) {
      sendJsonRpcError(res, 500, -32603, "Internal server error", context);
    }
  }
}

function readRequestBody(req: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];

    req.on("data", (chunk) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    });

    req.on("error", reject);

    req.on("end", () => {
      resolve(Buffer.concat(chunks));
    });
  });
}

// ============================================================================
// SERVER STARTUP
// ============================================================================

export async function startHttpServer(
  port: number,
  host: string,
  mcpServer: Server,
  logSecurityStatus: () => void,
  logServerStats: () => void,
): Promise<void> {
  // Transport storage for session management (SDK pattern)
  const transports: TransportMap = {};

  // Security warning
  if (host === "0.0.0.0") {
    serverLogger.warn("Binding to 0.0.0.0 (all interfaces) - ensure API key is configured!");
  }

  // Create HTTP server
  const httpServer = createServer(async (req, res) => {
    const context = createRequestContext(req);

    try {
      // Route: Health check (no auth required)
      if (isHealthCheckRequest(req)) {
        handleHealthCheck(res, context);
        return;
      }

      // Route: MCP endpoint (auth required, all methods supported)
      if (req.url === MCP_ENDPOINT) {
        await handleMCPRequest(req, res, context, mcpServer, transports);
        return;
      }

      // Route: Unknown endpoint
      serverLogger.warn("Unknown endpoint", {
        requestId: context.requestId,
        url: req.url,
      });

      sendJsonRpcError(res, 404, -32000, `Not Found: Unknown endpoint '${req.url}'`, context);
    } catch (error) {
      serverLogger.error("Unhandled request error", {
        requestId: context.requestId,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });

      if (!res.headersSent) {
        sendJsonRpcError(res, 500, -32603, "Internal server error", context);
      }
    }
  });

  // Start server
  await new Promise<void>((resolve, reject) => {
    httpServer.listen(port, host, () => resolve());
    httpServer.on("error", reject);
  });

  // Graceful shutdown
  const cleanup = async () => {
    serverLogger.info("Shutting down server...");

    // Close all active transports
    const sessionIds = Object.keys(transports);
    if (sessionIds.length > 0) {
      serverLogger.info(`Closing ${sessionIds.length} active sessions`);
      await Promise.all(
        sessionIds.map(async (sessionId) => {
          try {
            await transports[sessionId].close();
            delete transports[sessionId];
          } catch (error) {
            serverLogger.error(`Error closing transport for session ${sessionId}`, {
              error: error instanceof Error ? error.message : String(error),
            });
          }
        }),
      );
    }

    httpServer.close(() => process.exit(0));
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  // Log startup info
  serverLogger.info("MCP Server ready (Streamable HTTP Transport - Protocol 2025-03-26)");
  serverLogger.info(`   URL: http://${host}:${port}${MCP_ENDPOINT}`);
  serverLogger.info(`   Health: http://${host}:${port}/health`);
  logSecurityStatus();
  logServerStats();
}
