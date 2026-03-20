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

import type {MCPPromptDefinition, PromptProvider, PromptMessage} from "./types.js";
import logger from "../utils/logger.js";

const promptLogger = logger.child("prompts");

// Global prompts array - single source of truth
const prompts: PromptProvider[] = [];

/**
 * Create and register a prompt provider
 *
 * Usage:
 *   const prompt = createAndRegisterPrompt({ name, description, render: async () => ({ messages }) });
 *
 * This function is called during prompt module imports (auto-registration pattern)
 */
export function createAndRegisterPrompt(prompt: PromptProvider): PromptProvider {
  if (prompts.some((p) => p.name === prompt.name)) {
    promptLogger.warn(`Prompt '${prompt.name}' already registered, overwriting...`);
  }

  prompts.push(prompt);
  promptLogger.info(`Prompt registered: ${prompt.name}`);
  return prompt;
}

/**
 * Get all prompt definitions (for MCP ListPrompts response)
 */
export function getPromptDefinitions(): MCPPromptDefinition[] {
  return prompts.map((provider) => ({
    name: provider.name,
    description: provider.description,
    arguments: provider.arguments,
    toolset: provider.toolset,
    tags: provider.tags,
    category: provider.category,
    usage: provider.usage,
    maxTokens: provider.maxTokens,
  }));
}

/**
 * Get a prompt by name
 */
export function getPrompt(name: string): PromptProvider | undefined {
  return prompts.find((p) => p.name === name);
}

/**
 * Get a prompt with rendered messages (prompts/get)
 *
 * Handles:
 * - Prompt lookup
 * - Arguments validation via Zod schema
 * - Template rendering
 */
export async function renderPrompt(name: string, args?: Record<string, any>): Promise<{messages: PromptMessage[]}> {
  const prompt = getPrompt(name);

  if (!prompt) {
    throw new Error(`Prompt not found: ${name}`);
  }

  // Validate arguments if schema is provided
  if (prompt.argumentsSchema && args) {
    try {
      prompt.argumentsSchema.parse(args);
    } catch (error) {
      throw new Error(`Invalid prompt arguments: ${String(error)}`);
    }
  }

  // Execute prompt provider (render template)
  const messages = await prompt.render(args);

  return {messages};
}

/**
 * Get count of registered prompts
 */
export function getPromptCount(): number {
  return prompts.length;
}

/**
 * Check if a prompt exists
 */
export function hasPrompt(name: string): boolean {
  return prompts.some((p) => p.name === name);
}

/** Singleton registry object — convenience wrapper over the named exports. */
export const promptRegistry = {
  register: createAndRegisterPrompt,
  listDefinitions: getPromptDefinitions,
  get: renderPrompt,
  get count(): number {
    return getPromptCount();
  },
  has: hasPrompt,
};
