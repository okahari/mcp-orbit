import {describe, it, expect, beforeEach} from "vitest";
import {z} from "zod";
import {registerTool, getTool, getToolCount, getToolDefinitions, executeTool} from "../core/server.js";
import type {Tool} from "../core/types.js";

function createEchoTool(name = "test_echo"): Tool {
  const inputSchema = z.object({
    message: z.string().describe("Message to echo"),
  });

  return {
    definition: {
      name,
      description: "Echo a message back",
      inputSchema: {
        type: "object",
        properties: {message: {type: "string"}},
        required: ["message"],
      },
    },
    runtimeInputSchema: inputSchema,
    async execute(args: unknown) {
      const {message} = inputSchema.parse(args);
      return {
        content: [{type: "text", text: message}],
      };
    },
  };
}

describe("Tool Registry", () => {
  // Note: tool registry is global (module-level Map), so tools persist across tests.
  // We use unique names per test to avoid interference.

  it("registers and retrieves a tool", () => {
    const tool = createEchoTool("reg_retrieve");
    registerTool(tool);

    const retrieved = getTool("reg_retrieve");
    expect(retrieved).toBeDefined();
    expect(retrieved!.definition.name).toBe("reg_retrieve");
  });

  it("getTool returns undefined for unknown tools", () => {
    expect(getTool("nonexistent_tool_xyz")).toBeUndefined();
  });

  it("getToolCount reflects registered tools", () => {
    const before = getToolCount();
    registerTool(createEchoTool(`count_test_${Date.now()}`));
    expect(getToolCount()).toBe(before + 1);
  });

  it("getToolDefinitions returns all definitions", () => {
    registerTool(createEchoTool("def_test_a"));
    registerTool(createEchoTool("def_test_b"));

    const defs = getToolDefinitions();
    const names = defs.map((d) => d.name);
    expect(names).toContain("def_test_a");
    expect(names).toContain("def_test_b");
  });

  it("overwrites existing tool on re-register", () => {
    const tool1 = createEchoTool("overwrite_test");
    tool1.definition.description = "Version 1";
    registerTool(tool1);

    const tool2 = createEchoTool("overwrite_test");
    tool2.definition.description = "Version 2";
    registerTool(tool2);

    const retrieved = getTool("overwrite_test");
    expect(retrieved!.definition.description).toBe("Version 2");
  });
});

describe("Tool Execution", () => {
  it("executes a tool with valid args", async () => {
    registerTool(createEchoTool("exec_valid"));

    const result = await executeTool("exec_valid", {message: "hello"});
    expect(result.content).toHaveLength(1);
    expect(result.content[0]).toEqual({type: "text", text: "hello"});
    expect(result.isError).toBeFalsy();
  });

  it("throws on unknown tool", async () => {
    await expect(executeTool("unknown_tool_xyz", {})).rejects.toThrow("Unknown tool");
  });

  it("throws on invalid args (Zod validation)", async () => {
    registerTool(createEchoTool("exec_invalid"));

    await expect(executeTool("exec_invalid", {message: 123})).rejects.toThrow();
  });

  it("handles tool execution errors", async () => {
    const failingTool: Tool = {
      definition: {
        name: "exec_failing",
        description: "Always fails",
        inputSchema: {type: "object", properties: {}},
      },
      runtimeInputSchema: z.object({}),
      async execute() {
        throw new Error("Intentional failure");
      },
    };
    registerTool(failingTool);

    await expect(executeTool("exec_failing", {})).rejects.toThrow("Intentional failure");
  });
});
