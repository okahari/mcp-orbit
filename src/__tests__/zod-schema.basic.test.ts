import {describe, it, expect} from "vitest";
import {z} from "zod";
import {zodToMcpJsonSchema, isZodArray, fixAdditionalProperties} from "../utils/zod-to-mcp-schema.js";

describe("zodToMcpJsonSchema", () => {
  it("converts a simple object schema", () => {
    const schema = z.object({
      name: z.string().describe("A name"),
      age: z.number().describe("An age"),
    });

    const result = zodToMcpJsonSchema(schema);
    expect(result).toHaveProperty("type", "object");
    expect(result).toHaveProperty("properties.name");
    expect(result).toHaveProperty("properties.age");
    expect((result as any).properties.name.type).toBe("string");
    expect((result as any).properties.age.type).toBe("number");
  });

  it("includes required fields", () => {
    const schema = z.object({
      required: z.string(),
      optional: z.string().optional(),
    });

    const result = zodToMcpJsonSchema(schema) as any;
    expect(result.required).toContain("required");
    expect(result.required).not.toContain("optional");
  });

  it("handles enum types", () => {
    const schema = z.object({
      color: z.enum(["red", "green", "blue"]),
    });

    const result = zodToMcpJsonSchema(schema) as any;
    expect(result.properties.color.enum).toEqual(["red", "green", "blue"]);
  });

  it("handles nested objects", () => {
    const schema = z.object({
      nested: z.object({
        inner: z.string(),
      }),
    });

    const result = zodToMcpJsonSchema(schema) as any;
    expect(result.properties.nested.type).toBe("object");
    expect(result.properties.nested.properties.inner.type).toBe("string");
  });

  it("handles arrays", () => {
    const schema = z.object({
      items: z.array(z.string()),
    });

    const result = zodToMcpJsonSchema(schema) as any;
    expect(result.properties.items.type).toBe("array");
    expect(result.properties.items.items.type).toBe("string");
  });

  it("wraps top-level array schemas in object wrapper", () => {
    const schema = z.array(z.string());

    const result = zodToMcpJsonSchema(schema) as any;
    // Array schemas should be wrapped for MCP compliance
    expect(result.type).toBe("object");
    expect(result.properties.result).toBeDefined();
  });

  it("preserves descriptions", () => {
    const schema = z.object({
      field: z.string().describe("My description"),
    });

    const result = zodToMcpJsonSchema(schema) as any;
    expect(result.properties.field.description).toBe("My description");
  });
});

describe("isZodArray", () => {
  it("detects array schemas", () => {
    expect(isZodArray(z.array(z.string()))).toBe(true);
  });

  it("rejects non-array schemas", () => {
    expect(isZodArray(z.object({}))).toBe(false);
    expect(isZodArray(z.string())).toBe(false);
    expect(isZodArray(z.number())).toBe(false);
  });
});

describe("fixAdditionalProperties", () => {
  it("normalizes additionalProperties to boolean", () => {
    const schema = {type: "object", additionalProperties: {}};
    const result = fixAdditionalProperties(schema, true);
    expect(result.additionalProperties).toBe(true);
  });

  it("preserves existing boolean additionalProperties", () => {
    const schema = {type: "object", additionalProperties: false};
    const result = fixAdditionalProperties(schema, true);
    expect(result.additionalProperties).toBe(false);
  });
});
