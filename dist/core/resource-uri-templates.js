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
 * Parse RFC 6570 URI template and create a regex matcher
 */
export function parseURITemplate(template) {
    // Extract all template variables: {var}, {+var}, {#var}, etc.
    const variableRegex = /\{([+#./?&]?)([a-zA-Z_][a-zA-Z0-9_]*(?:,[a-zA-Z_][a-zA-Z0-9_]*)*)\}/g;
    const variables = [];
    const parts = [];
    let lastIndex = 0;
    // Build regex pattern from template
    let match;
    while ((match = variableRegex.exec(template)) !== null) {
        // Add literal part before this match
        if (match.index > lastIndex) {
            const literal = template.substring(lastIndex, match.index);
            parts.push({
                type: "literal",
                value: literal.replace(/[.+?^${}()[\]|\\]/g, "\\$&"), // Escape special regex chars
            });
        }
        const operator = match[1]; // e.g., '+', '#', '.', '/', '?', '&'
        const varNames = match[2].split(","); // Handle multiple variables in one template
        varNames.forEach((varName) => {
            if (!variables.includes(varName)) {
                variables.push(varName);
            }
        });
        // Add regex pattern for this template variable
        const replacement = getRegexForOperator(operator, varNames);
        parts.push({
            type: "pattern",
            value: replacement,
        });
        lastIndex = match.index + match[0].length;
    }
    // Add any remaining literal part
    if (lastIndex < template.length) {
        const literal = template.substring(lastIndex);
        parts.push({
            type: "literal",
            value: literal.replace(/[.+?^${}()[\]|\\]/g, "\\$&"),
        });
    }
    const regexPattern = parts.map((p) => p.value).join("");
    const regex = new RegExp(`^${regexPattern}$`);
    return {
        pattern: template,
        regex,
        variables,
    };
}
/**
 * Get regex pattern for RFC 6570 operator
 */
function getRegexForOperator(operator, _varNames) {
    // Different operators allow different characters
    switch (operator) {
        case "+": // Reserved characters allowed
        case "#": // Fragment (reserved chars allowed)
            return `([a-zA-Z0-9\\-_.~:/?#[\\]@!$&'()*+,;=]*)`;
        case ".": // Label (dots, no slashes)
            return `([a-zA-Z0-9\\-_~]*)`;
        case "/": // Path (no leading slash in capture)
            return `([a-zA-Z0-9\\-_~./]*)`;
        case "?": // Query (unreserved + reserved)
        case "&": // Query continuation
            return `([a-zA-Z0-9\\-_.~:/?#[\\]@!$&'()*+,;=%]*)`;
        default: // Simple expansion (unreserved chars only: A-Z a-z 0-9 - . _ ~)
            return `([a-zA-Z0-9\\-_~.]*)`;
    }
}
/**
 * Match a URI against a template and extract variables
 */
export function matchURITemplate(uri, template) {
    const regexMatch = template.regex.exec(uri);
    if (!regexMatch) {
        return { matched: false, variables: {} };
    }
    const variables = {};
    template.variables.forEach((varName, index) => {
        variables[varName] = regexMatch[index + 1] || "";
    });
    return { matched: true, variables };
}
/**
 * Resolve a URI template with specific variable values
 * Example: resolveURITemplate("cache://tools/{id}", { id: "123" }) => "cache://tools/123"
 */
export function resolveURITemplate(template, variables) {
    let resolved = template;
    const variableRegex = /\{([+#./?&]?)([a-zA-Z_][a-zA-Z0-9_]*)\}/g;
    let match;
    while ((match = variableRegex.exec(template)) !== null) {
        const operator = match[1];
        const varName = match[2];
        const value = variables[varName] || "";
        // Build the replacement based on operator
        let replacement = "";
        switch (operator) {
            case "+":
                replacement = value; // Reserved chars allowed, no prefix
                break;
            case "#":
                replacement = value ? `#${value}` : "";
                break;
            case ".":
                replacement = value ? `.${value}` : "";
                break;
            case "/":
                replacement = value ? `/${value}` : "";
                break;
            case "?":
                replacement = value ? `?${varName}=${value}` : "";
                break;
            case "&":
                replacement = value ? `&${varName}=${value}` : "";
                break;
            default:
                replacement = value; // Simple expansion
        }
        resolved = resolved.replace(match[0], replacement);
    }
    return resolved;
}
/**
 * Template Registry for matching dynamic resources
 */
export class TemplateRegistry {
    templates = new Map();
    /**
     * Register a URI template pattern
     */
    registerTemplate(pattern) {
        if (!this.templates.has(pattern)) {
            this.templates.set(pattern, parseURITemplate(pattern));
        }
    }
    /**
     * Find matching template for a given URI
     */
    findMatchingTemplate(uri) {
        for (const [pattern, template] of this.templates) {
            const match = matchURITemplate(uri, template);
            if (match.matched) {
                return { pattern, match };
            }
        }
        return null;
    }
    /**
     * Get all registered templates
     */
    getTemplates() {
        return Array.from(this.templates.keys());
    }
}
//# sourceMappingURL=resource-uri-templates.js.map