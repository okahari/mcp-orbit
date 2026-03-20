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
export function parseURITemplate(template: string): URITemplate {
  // Extract all template variables: {var}, {+var}, {#var}, etc.
  const variableRegex = /\{([+#./?&]?)([a-zA-Z_][a-zA-Z0-9_]*(?:,[a-zA-Z_][a-zA-Z0-9_]*)*)\}/g;
  const variables: string[] = [];
  const parts: Array<{type: "literal" | "pattern"; value: string}> = [];
  let lastIndex = 0;

  // Build regex pattern from template
  let match: RegExpExecArray | null;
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
function getRegexForOperator(operator: string, _varNames: string[]): string {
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
export function matchURITemplate(uri: string, template: URITemplate): URIMatch {
  const regexMatch = template.regex.exec(uri);

  if (!regexMatch) {
    return {matched: false, variables: {}};
  }

  const variables: Record<string, string> = {};
  template.variables.forEach((varName, index) => {
    variables[varName] = regexMatch[index + 1] || "";
  });

  return {matched: true, variables};
}

/**
 * Resolve a URI template with specific variable values
 * Example: resolveURITemplate("cache://tools/{id}", { id: "123" }) => "cache://tools/123"
 */
export function resolveURITemplate(template: string, variables: Record<string, string>): string {
  let resolved = template;
  const variableRegex = /\{([+#./?&]?)([a-zA-Z_][a-zA-Z0-9_]*)\}/g;

  let match: RegExpExecArray | null;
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
  private templates: Map<string, URITemplate> = new Map();

  /**
   * Register a URI template pattern
   */
  registerTemplate(pattern: string): void {
    if (!this.templates.has(pattern)) {
      this.templates.set(pattern, parseURITemplate(pattern));
    }
  }

  /**
   * Find matching template for a given URI
   */
  findMatchingTemplate(uri: string): {pattern: string; match: URIMatch} | null {
    for (const [pattern, template] of this.templates) {
      const match = matchURITemplate(uri, template);
      if (match.matched) {
        return {pattern, match};
      }
    }
    return null;
  }

  /**
   * Get all registered templates
   */
  getTemplates(): string[] {
    return Array.from(this.templates.keys());
  }
}
