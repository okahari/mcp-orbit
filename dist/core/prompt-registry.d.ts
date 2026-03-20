/**
 * Prompt Registry - Simplified
 *
 * Auto-registration pattern with direct array access.
 *
 * Prompts = Templated messages & workflows for users
 * - Chat templates with variables
 * - Workflow assistants
 * - Guided interactions
 */
import type { MCPPromptDefinition, PromptProvider, PromptMessage } from "./types.js";
/**
 * Create and register a prompt provider
 *
 * Usage:
 *   const prompt = createAndRegisterPrompt({ name, description, render: async () => ({ messages }) });
 *
 * This function is called during prompt module imports (auto-registration pattern)
 */
export declare function createAndRegisterPrompt(prompt: PromptProvider): PromptProvider;
/**
 * Get all prompt definitions (for MCP ListPrompts response)
 */
export declare function getPromptDefinitions(): MCPPromptDefinition[];
/**
 * Get a prompt by name
 */
export declare function getPrompt(name: string): PromptProvider | undefined;
/**
 * Get a prompt with rendered messages (prompts/get)
 *
 * Handles:
 * - Prompt lookup
 * - Arguments validation via Zod schema
 * - Template rendering
 */
export declare function renderPrompt(name: string, args?: Record<string, any>): Promise<{
    messages: PromptMessage[];
}>;
/**
 * Get count of registered prompts
 */
export declare function getPromptCount(): number;
/**
 * Check if a prompt exists
 */
export declare function hasPrompt(name: string): boolean;
/** Singleton registry object — convenience wrapper over the named exports. */
export declare const promptRegistry: {
    register: typeof createAndRegisterPrompt;
    listDefinitions: typeof getPromptDefinitions;
    get: typeof renderPrompt;
    readonly count: number;
    has: typeof hasPrompt;
};
//# sourceMappingURL=prompt-registry.d.ts.map