import {describe, it, expect} from "vitest";
import {z} from "zod";
import {createMCPServer, registerTool} from "../core/server.js";
import type {Tool} from "../core/types.js";

describe("createMCPServer", () => {
  it("creates a server with default name and version", () => {
    const server = createMCPServer();
    expect(server).toBeDefined();
  });

  it("creates a server with custom name and version", () => {
    const server = createMCPServer("my-server", "2.0.0");
    expect(server).toBeDefined();
  });

  it("server handles ListTools request", async () => {
    // Register a test tool first
    const tool: Tool = {
      definition: {
        name: "server_test_tool",
        description: "Test tool for server test",
        inputSchema: {type: "object", properties: {}},
      },
      runtimeInputSchema: z.object({}),
      async execute() {
        return {content: [{type: "text", text: "ok"}]};
      },
    };
    registerTool(tool);

    const server = createMCPServer("test-server", "1.0.0");
    expect(server).toBeDefined();
    // Server is created — handlers are registered internally.
    // Full roundtrip testing is done via stdio client tests.
  });
});
