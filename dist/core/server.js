import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema, ListResourcesRequestSchema, ReadResourceRequestSchema, ListPromptsRequestSchema, GetPromptRequestSchema, } from "@modelcontextprotocol/sdk/types.js";
import { inspect } from "node:util";
import { resourceRegistry } from "./resource-registry.js";
import { promptRegistry } from "./prompt-registry.js";
import { startHttpServer } from "./server-http.js";
import { startStdioServer } from "./server-stdio.js";
import logger from "../utils/logger.js";
import { isZodArray } from "../utils/zod-to-mcp-schema.js";
const serverLogger = logger.child("server");
const toolLogger = logger.child("tools");
const DEFAULT_HTTP_PORT = 3333;
const DEFAULT_HTTP_HOST = "0.0.0.0";
const MAX_PREVIEW = 160;
const toolRegistry = new Map();
export function registerTool(tool) {
    if (toolRegistry.has(tool.definition.name)) {
        toolLogger.warn(`Tool '${tool.definition.name}' already registered, overwriting.`);
    }
    toolRegistry.set(tool.definition.name, tool);
}
export function getTool(name) {
    return toolRegistry.get(name);
}
export function getToolDefinitions() {
    return Array.from(toolRegistry.values()).map((tool) => {
        const def = tool.definition;
        // Inject tags into _meta so they survive MCP SDK's Zod stripping
        if (def.tags && def.tags.length > 0) {
            return { ...def, _meta: { ...def._meta, tags: def.tags } };
        }
        return def;
    });
}
export function getToolCount() {
    return toolRegistry.size;
}
// Helpers
const getErrorMsg = (err) => (err instanceof Error ? `${err.name}: ${err.message}` : String(err));
const truncate = (text, maxLen) => (text.length <= maxLen ? text : `${text.slice(0, maxLen - 3)}...`);
const formatArgsPreview = (args) => {
    try {
        const sanitized = JSON.parse(JSON.stringify(args));
        const preview = inspect(sanitized, {
            depth: 2,
            breakLength: 80,
            maxArrayLength: 10,
            maxStringLength: 120,
            colors: false,
        });
        return truncate(preview, MAX_PREVIEW).replace(/\s+/g, " ").trim();
    }
    catch {
        return "[unprintable arguments]";
    }
};
const formatResultSummary = (result) => {
    const parts = [result.isError ? "error" : "ok"];
    if (Array.isArray(result.content) && result.content.length > 0) {
        const firstContent = result.content[0];
        if (firstContent?.type === "text" && typeof firstContent.text === "string") {
            parts.push(`text="${truncate(firstContent.text.trim(), MAX_PREVIEW)}"`);
        }
        else {
            const types = [...new Set(result.content.map((c) => c.type))];
            parts.push(`contentTypes=[${types.join(",")}]`);
        }
    }
    else {
        parts.push("content=none");
    }
    const structured = result.structuredContent;
    if (structured !== undefined) {
        if (Array.isArray(structured)) {
            parts.push(`structured=array(len=${structured.length})`);
        }
        else if (structured && typeof structured === "object") {
            const keys = Object.keys(structured).slice(0, 4);
            const hasMore = Object.keys(structured).length > keys.length ? "..." : "";
            parts.push(`structuredKeys=[${keys.join(",")}${hasMore}]`);
        }
        else {
            parts.push(`structured=${typeof structured}`);
        }
    }
    return parts.join(" | ");
};
const getRuntimeInputSchema = (tool) => {
    if (!tool.runtimeInputSchema) {
        throw new Error(`Tool '${tool.definition.name}' has no runtimeInputSchema configured`);
    }
    return tool.runtimeInputSchema;
};
const getRuntimeOutputSchema = (tool) => tool.runtimeOutputSchema;
export async function executeTool(name, args) {
    const tool = getTool(name);
    if (!tool)
        throw new Error(`Unknown tool: ${name}`);
    const logPrefix = `[tool] ${name}`;
    const start = Date.now();
    toolLogger.info(`🔧 TOOL CALL: ${name} | args=${formatArgsPreview(args)}`);
    let validatedArgs;
    try {
        validatedArgs = getRuntimeInputSchema(tool).parse(args);
    }
    catch (error) {
        const duration = Date.now() - start;
        toolLogger.error(`${logPrefix} validation failed (${duration}ms): ${getErrorMsg(error)}`);
        throw error;
    }
    let result;
    try {
        result = await tool.execute(validatedArgs);
    }
    catch (error) {
        const duration = Date.now() - start;
        toolLogger.error(`${logPrefix} execution failed (${duration}ms): ${getErrorMsg(error)}`);
        throw error;
    }
    const duration = Date.now() - start;
    toolLogger.info(`✅ TOOL COMPLETED: ${name} | ${duration}ms | status=${result.isError ? "ERROR" : "OK"}`);
    return result;
}
export function createMCPServer(name = "mcp-orbit", version = "1.0.0") {
    const server = new Server({
        name,
        version,
    }, {
        capabilities: {
            tools: {},
            resources: { listChanged: true },
            prompts: {},
        },
    });
    server.setRequestHandler(ListToolsRequestSchema, async () => {
        try {
            const definitions = getToolDefinitions();
            return {
                tools: definitions,
            };
        }
        catch (error) {
            serverLogger.error("Error getting tool definitions:", getErrorMsg(error));
            throw error; // Re-throw to ensure the client receives an error response
        }
    });
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        try {
            const result = await executeTool(name, args);
            const tool = getTool(name);
            const runtimeOutputSchema = tool ? getRuntimeOutputSchema(tool) : undefined;
            // Automatically wrap array outputs to match the schema transformation
            if (runtimeOutputSchema && isZodArray(runtimeOutputSchema) && result.structuredContent) {
                result.structuredContent = { result: result.structuredContent };
            }
            return {
                content: result.content,
                structuredContent: result.structuredContent,
                _meta: result._meta,
                isError: result.isError,
            };
        }
        catch (error) {
            return {
                isError: true,
                content: [{ type: "text", text: `Tool execution failed: ${getErrorMsg(error)}` }],
            };
        }
    });
    server.setRequestHandler(ListResourcesRequestSchema, async () => ({
        resources: resourceRegistry.listDefinitions(),
    }));
    server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
        try {
            return await resourceRegistry.read(request.params.uri);
        }
        catch (error) {
            throw new Error(`Failed to read resource: ${getErrorMsg(error)}`);
        }
    });
    server.setRequestHandler(ListPromptsRequestSchema, async () => ({
        prompts: promptRegistry.listDefinitions(),
    }));
    server.setRequestHandler(GetPromptRequestSchema, async (request) => {
        const { name, arguments: args } = request.params;
        try {
            return await promptRegistry.get(name, args);
        }
        catch (error) {
            throw new Error(`Failed to get prompt: ${getErrorMsg(error)}`);
        }
    });
    return server;
}
function logSecurityStatus() {
    const status = process.env.MCP_ORBIT_API_KEY
        ? "   Auth: ✓ API Key authentication enabled"
        : "   Auth: ✗ No MCP_ORBIT_API_KEY set — server accepts all requests (development mode).";
    const logger = process.env.MCP_ORBIT_API_KEY ? serverLogger.info : serverLogger.warn;
    logger(status);
}
function logServerStats() {
    const toolNames = getToolDefinitions()
        .map((t) => t.name)
        .join(", ");
    const resourceUris = resourceRegistry
        .listDefinitions()
        .map((r) => r.uri)
        .join(", ");
    const promptNames = promptRegistry
        .listDefinitions()
        .map((p) => p.name)
        .join(", ");
    serverLogger.info(`   Tools:     ${getToolCount()} (${toolNames})`);
    serverLogger.info(`   Resources: ${resourceRegistry.count} (${resourceUris})`);
    serverLogger.info(`   Prompts:   ${promptRegistry.count} (${promptNames})`);
}
export async function startServer(config) {
    config.tools?.forEach((tool) => registerTool(tool));
    const mcpServer = createMCPServer(config.serverName, config.serverVersion);
    const { mode, httpPort = DEFAULT_HTTP_PORT, httpHost = DEFAULT_HTTP_HOST } = config;
    if (mode === "http") {
        await startHttpServer(httpPort, httpHost, mcpServer, logSecurityStatus, logServerStats);
    }
    else {
        await startStdioServer(mcpServer, logServerStats);
    }
}
//# sourceMappingURL=server.js.map