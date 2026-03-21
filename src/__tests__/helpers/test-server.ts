/**
 * Minimal test server for stdio roundtrip tests.
 * Registers one echo tool and starts in stdio mode.
 */
import {z} from "zod";
import {registerTool, startServer} from "../../core/server.js";
import {applyPreInit} from "../../cli.js";
import {zodToMcpJsonSchema} from "../../utils/zod-to-mcp-schema.js";
import type {Tool, JsonSchema} from "../../core/types.js";

const inputSchema = z.object({
  message: z.string().describe("Message to echo back"),
});

const tool: Tool = {
  definition: {
    name: "roundtrip_echo",
    description: "Echo for roundtrip test",
    inputSchema: zodToMcpJsonSchema(inputSchema) as JsonSchema,
  },
  runtimeInputSchema: inputSchema,
  async execute(args: unknown) {
    const {message} = inputSchema.parse(args);
    return {
      content: [{type: "text", text: `echo: ${message}`}],
    };
  },
};

registerTool(tool);

const config = {mode: "stdio" as const};
applyPreInit(config);
startServer({...config, serverName: "test-roundtrip-server", serverVersion: "0.0.1"});
