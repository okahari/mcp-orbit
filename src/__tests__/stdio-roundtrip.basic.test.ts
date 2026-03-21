import {describe, it, expect, afterAll} from "vitest";
import {StdioMCPClient} from "../clients/mcp-stdio.js";
import path from "path";
import {fileURLToPath} from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Stdio Roundtrip Test
 *
 * Spawns a minimal MCP server as a child process via StdioMCPClient,
 * then tests tool listing and tool calling through the stdio transport.
 *
 * Uses a small inline test server script that registers one echo tool.
 */

// Path to the test server helper script
const TEST_SERVER_SCRIPT = path.resolve(__dirname, "helpers", "test-server.ts");

// We need to run the .js version (compiled), or use tsx.
// Since vitest runs .ts natively, we'll use a .js entrypoint approach.
// Instead, let's use node with the built dist output.
const DIST_DIR = path.resolve(__dirname, "..", "..", "dist");

describe("Stdio Roundtrip", () => {
  let client: StdioMCPClient | undefined;

  afterAll(async () => {
    if (client) {
      await client.close();
    }
  });

  it("lists tools from a stdio server", async () => {
    client = new StdioMCPClient({
      name: "test-roundtrip",
      command: "node",
      args: [path.join(DIST_DIR, "__tests__", "helpers", "test-server.js"), "--stdio"],
    });

    const {tools} = await client.listTools(10000);
    expect(tools.length).toBeGreaterThan(0);

    const echoTool = tools.find((t) => t.name === "roundtrip_echo");
    expect(echoTool).toBeDefined();
    expect(echoTool!.description).toBe("Echo for roundtrip test");
  });

  it("calls a tool via stdio", async () => {
    // client should still be connected from the previous test
    if (!client) {
      client = new StdioMCPClient({
        name: "test-roundtrip-call",
        command: "node",
        args: [path.join(DIST_DIR, "__tests__", "helpers", "test-server.js"), "--stdio"],
      });
    }

    const result = await client.callTool("roundtrip_echo", {message: "ping"}, 10000);
    expect(result.content).toBeDefined();
    expect(result.content.length).toBeGreaterThan(0);

    const textContent = result.content.find((c) => c.type === "text");
    expect(textContent).toBeDefined();
    expect(textContent!.text).toContain("ping");
  });
});
