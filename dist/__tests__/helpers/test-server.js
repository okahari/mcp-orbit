/**
 * Minimal test server for stdio roundtrip tests.
 * Registers one echo tool and starts in stdio mode.
 */
import { z } from "zod";
import { registerTool, startServer } from "../../core/server.js";
import { applyPreInit } from "../../cli.js";
import { zodToMcpJsonSchema } from "../../utils/zod-to-mcp-schema.js";
const inputSchema = z.object({
    message: z.string().describe("Message to echo back"),
});
const tool = {
    definition: {
        name: "roundtrip_echo",
        description: "Echo for roundtrip test",
        inputSchema: zodToMcpJsonSchema(inputSchema),
    },
    runtimeInputSchema: inputSchema,
    async execute(args) {
        const { message } = inputSchema.parse(args);
        return {
            content: [{ type: "text", text: `echo: ${message}` }],
        };
    },
};
registerTool(tool);
const config = { mode: "stdio" };
applyPreInit(config);
startServer({ ...config, serverName: "test-roundtrip-server", serverVersion: "0.0.1" });
//# sourceMappingURL=test-server.js.map