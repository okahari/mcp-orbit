import {z} from "zod";
import type {Tool, MCPToolResult, MCPPlugin} from "../core/types.js";
import {zodToMcpJsonSchema} from "../utils/zod-to-mcp-schema.js";
import {dynamicResourceManager} from "../utils/dynamic-resource-manager.js";

/**
 * Diagnostics Plugin for mcp-orbit
 * 
 * Provides tools for validating protocol compliance, resource caching, 
 * error handling, and complex schema validation.
 */

// ── Echo Tool ─────────────────────────────────────────────────────────────────
const echoTool: Tool = {
  definition: {
    name: "echo_tool",
    description: "Echoes the input back to the caller. Used for basic connectivity tests.",
    inputSchema: zodToMcpJsonSchema(z.object({
      message: z.string().describe("The message to echo")
    })) as any,
    tags: ["diagnostics", "basic"]
  },
  runtimeInputSchema: z.object({ message: z.string() }),
  execute: async (args: any) => ({
    content: [{ type: "text", text: args.message }]
  })
};

// ── Large Data Tool (DRM Test) ────────────────────────────────────────────────
const largeDataTool: Tool = {
  definition: {
    name: "large_data_tool",
    description: "Generates a large JSON payload to test resource caching (DRM).",
    inputSchema: zodToMcpJsonSchema(z.object({
      count: z.number().int().min(1).max(5000).default(1000).describe("Number of items to generate")
    })) as any,
    tags: ["diagnostics", "drm"]
  },
  runtimeInputSchema: z.object({ count: z.number().int() }),
  execute: async (args: any) => {
    const data = Array.from({ length: args.count }, (_, i) => ({
      id: i,
      uuid: crypto.randomUUID(),
      timestamp: Date.now(),
      payload: "x".repeat(100), // ~100 bytes per item
      active: i % 2 === 0
    }));

    // Check if it should be cached
    const resourceUri = await dynamicResourceManager.storeIfLarge("large_data_tool", data);

    if (resourceUri) {
      return {
        content: [{ 
          type: "text", 
          text: `Result stored as resource due to size (${JSON.stringify(data).length} bytes).\n${dynamicResourceManager.getChatMessage(resourceUri)}` 
        }],
        _meta: { resourceUri, size: JSON.stringify(data).length }
      };
    }

    return {
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      structuredContent: data
    };
  }
};

// ── Error Tool ────────────────────────────────────────────────────────────────
const errorTool: Tool = {
  definition: {
    name: "error_tool",
    description: "Intentionally fails to test client-side error handling.",
    inputSchema: zodToMcpJsonSchema(z.object({
      mode: z.enum(["isError", "throw"]).default("isError").describe("How to fail")
    })) as any,
    tags: ["diagnostics", "error"]
  },
  runtimeInputSchema: z.object({ mode: z.enum(["isError", "throw"]) }),
  execute: async (args: any) => {
    if (args.mode === "throw") {
      throw new Error("Intentional exception thrown from tool execution");
    }
    return {
      isError: true,
      content: [{ type: "text", text: "Intentional tool error (isError: true)" }]
    };
  }
};

// ── Schema Test Tool ──────────────────────────────────────────────────────────
const schemaTestTool: Tool = {
  definition: {
    name: "schema_test_tool",
    description: "Validates complex Zod schemas and nested structures.",
    inputSchema: zodToMcpJsonSchema(z.object({
      nested: z.object({
        array: z.array(z.string()),
        optional: z.string().optional(),
        union: z.union([z.string(), z.number()]),
        enum: z.enum(["A", "B", "C"])
      }),
      metadata: z.record(z.any()).optional()
    })) as any,
    tags: ["diagnostics", "schema"]
  },
  runtimeInputSchema: z.object({
    nested: z.object({
      array: z.array(z.string()),
      optional: z.string().optional(),
      union: z.union([z.string(), z.number()]),
      enum: z.enum(["A", "B", "C"])
    }),
    metadata: z.record(z.any()).optional()
  }),
  execute: async (args: any) => ({
    content: [{ type: "text", text: "Schema validation successful" }],
    structuredContent: args
  })
};

// ── Plugin Definition ─────────────────────────────────────────────────────────
export const diagnosticsPlugin: MCPPlugin = {
  name: "diagnostics",
  version: "1.0.0",
  description: "Internal diagnostics plugin for protocol and framework validation",
  tools: [echoTool, largeDataTool, errorTool, schemaTestTool]
};
