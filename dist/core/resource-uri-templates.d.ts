/**
 * RFC 6570 URI Template Support
 *
 * Implements RFC 6570 URI template matching for resource patterns.
 * Enables pattern-based resource definitions like:
 *   - cache://tools/{id}
 *   - kraken://balance/{pair}
 *
 * See: https://tools.ietf.org/html/rfc6570
 */
/**
 * RFC 6570 template variables with operators:
 * - Simple expansion: {var}
 * - Reserved expansion: {+var}
 * - Fragment expansion: {#var}
 * - Label expansion: {.var}
 * - Path expansion: {/var}
 * - Parameter expansion: {?var}
 * - Query continuation: {&var}
 */
export interface URITemplate {
    pattern: string;
    regex: RegExp;
    variables: string[];
}
export interface URIMatch {
    matched: boolean;
    variables: Record<string, string>;
}
/**
 * Parse RFC 6570 URI template and create a regex matcher
 */
export declare function parseURITemplate(template: string): URITemplate;
/**
 * Match a URI against a template and extract variables
 */
export declare function matchURITemplate(uri: string, template: URITemplate): URIMatch;
/**
 * Resolve a URI template with specific variable values
 * Example: resolveURITemplate("cache://tools/{id}", { id: "123" }) => "cache://tools/123"
 */
export declare function resolveURITemplate(template: string, variables: Record<string, string>): string;
/**
 * Template Registry for matching dynamic resources
 */
export declare class TemplateRegistry {
    private templates;
    /**
     * Register a URI template pattern
     */
    registerTemplate(pattern: string): void;
    /**
     * Find matching template for a given URI
     */
    findMatchingTemplate(uri: string): {
        pattern: string;
        match: URIMatch;
    } | null;
    /**
     * Get all registered templates
     */
    getTemplates(): string[];
}
//# sourceMappingURL=resource-uri-templates.d.ts.map