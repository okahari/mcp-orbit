import {describe, it, expect} from "vitest";
import {z} from "zod";
import {registerPlugin, getTool, getToolCount, getToolDefinitions} from "../core/server.js";
import {resourceRegistry} from "../core/resource-registry.js";
import {promptRegistry} from "../core/prompt-registry.js";
import type {MCPPlugin} from "../core/types.js";

function createTestPlugin(name: string): MCPPlugin {
  const inputSchema = z.object({value: z.string()});

  return {
    name,
    version: "1.0.0",
    description: `Test plugin: ${name}`,
    tools: [
      {
        definition: {
          name: `${name}_tool`,
          description: `Tool from ${name}`,
          inputSchema: {type: "object", properties: {value: {type: "string"}}, required: ["value"]},
        },
        runtimeInputSchema: inputSchema,
        async execute(args: unknown) {
          const {value} = inputSchema.parse(args);
          return {content: [{type: "text", text: `${name}: ${value}`}]};
        },
      },
    ],
    resources: [
      {
        uri: `${name}://status`,
        name: `${name} status`,
        description: `Status resource from ${name}`,
        mimeType: "application/json",
        read: async () => ({text: JSON.stringify({status: "ok", plugin: name})}),
      },
    ],
    prompts: [
      {
        name: `${name}_prompt`,
        description: `Prompt from ${name}`,
        render: async () => [
          {role: "user" as const, content: {type: "text" as const, text: `Hello from ${name}`}},
        ],
      },
    ],
  };
}

describe("Plugin System", () => {
  it("registers a plugin with tools, resources, and prompts", async () => {
    const plugin = createTestPlugin("alpha");
    await registerPlugin(plugin);

    // Tool registered
    const tool = getTool("alpha_tool");
    expect(tool).toBeDefined();
    expect(tool!.definition.description).toBe("Tool from alpha");

    // Resource registered
    expect(resourceRegistry.has("alpha://status")).toBe(true);

    // Prompt registered
    expect(promptRegistry.has("alpha_prompt")).toBe(true);
  });

  it("registers a plugin with only tools", async () => {
    const plugin: MCPPlugin = {
      name: "tools-only",
      tools: [
        {
          definition: {
            name: "tools_only_tool",
            description: "Standalone tool",
            inputSchema: {type: "object", properties: {}},
          },
          runtimeInputSchema: z.object({}),
          async execute() {
            return {content: [{type: "text", text: "ok"}]};
          },
        },
      ],
    };
    await registerPlugin(plugin);

    expect(getTool("tools_only_tool")).toBeDefined();
  });

  it("registers an empty plugin without errors", async () => {
    const plugin: MCPPlugin = {name: "empty-plugin"};
    await registerPlugin(plugin);
    // Should not throw
  });

  it("calls init hook before registering tools", async () => {
    const order: string[] = [];

    const plugin: MCPPlugin = {
      name: "init-test",
      init: async () => {
        order.push("init");
      },
      tools: [
        {
          definition: {
            name: "init_test_tool",
            description: "Tool with init",
            inputSchema: {type: "object", properties: {}},
          },
          runtimeInputSchema: z.object({}),
          async execute() {
            return {content: [{type: "text", text: "ok"}]};
          },
        },
      ],
    };

    await registerPlugin(plugin);
    order.push("after");

    expect(order).toEqual(["init", "after"]);
    expect(getTool("init_test_tool")).toBeDefined();
  });

  it("multiple plugins can be registered", async () => {
    const pluginA = createTestPlugin("multi_a");
    const pluginB = createTestPlugin("multi_b");

    await registerPlugin(pluginA);
    await registerPlugin(pluginB);

    expect(getTool("multi_a_tool")).toBeDefined();
    expect(getTool("multi_b_tool")).toBeDefined();
    expect(resourceRegistry.has("multi_a://status")).toBe(true);
    expect(resourceRegistry.has("multi_b://status")).toBe(true);
  });
});
