/**
 * Core Type Definitions
 *
 * Base types for the mcp-orbit framework.
 */
export function toSerializableToolDefinition(tool) {
    return JSON.parse(JSON.stringify(tool.definition));
}
//# sourceMappingURL=types.js.map