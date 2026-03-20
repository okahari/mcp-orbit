/**
 * Generic HTTP Request Tool
 *
 * Universal tool for making HTTP requests to any REST API
 */
import { z } from "zod";
import { httpClient } from "../utils/http-client.js";
import { zodToMcpJsonSchema } from "../utils/zod-to-mcp-schema.js";
// ============================================================================
// SCHEMAS
// ============================================================================
const HTTPRequestInputSchema = z.object({
    url: z.string().url().describe("Target URL for the HTTP request"),
    method: z.enum(["GET", "POST", "PUT", "DELETE"]).default("GET").describe("HTTP method"),
    headers: z.record(z.string()).optional().describe("Optional HTTP headers"),
    queryParams: z
        .record(z.union([z.string(), z.number(), z.boolean()]))
        .optional()
        .describe("Query parameters for GET requests (flat key-value pairs)"),
    body: z.any().optional().describe("Request body (JSON) for POST/PUT/DELETE requests"),
    auth: z
        .object({
        type: z.enum(["bearer", "basic", "apikey"]),
        token: z.string().optional(),
        username: z.string().optional(),
        password: z.string().optional(),
        headerName: z.string().optional(),
    })
        .optional()
        .describe("Authentication configuration"),
});
const HTTPResponseOutputSchema = z.object({
    statusCode: z.number(),
    headers: z.record(z.string()).optional(),
    body: z.any(),
});
// ============================================================================
// TOOL DEFINITION
// ============================================================================
const httpRequestTool = {
    definition: {
        name: "http_request",
        description: "Make HTTP requests to REST APIs. Supports GET, POST, PUT, DELETE with authentication. " +
            "Security limits: 30s timeout, 10MB max response size.",
        inputSchema: zodToMcpJsonSchema(HTTPRequestInputSchema, {
            target: "jsonSchema7",
            $refStrategy: "none",
            allowedAdditionalProperties: true,
        }),
        outputSchema: zodToMcpJsonSchema(HTTPResponseOutputSchema, {
            target: "jsonSchema7",
            $refStrategy: "none",
            allowedAdditionalProperties: true,
        }),
        tags: ["http", "information"],
    },
    runtimeInputSchema: HTTPRequestInputSchema,
    runtimeOutputSchema: HTTPResponseOutputSchema,
    tags: ["http", "information"],
    async execute(args) {
        const params = HTTPRequestInputSchema.parse(args);
        const { url, method, headers, queryParams, body, auth } = params;
        try {
            // Build request URL with query params
            let requestUrl = url;
            if (queryParams && method === "GET") {
                const queryString = new URLSearchParams(Object.entries(queryParams).map(([k, v]) => [k, String(v)])).toString();
                requestUrl += "?" + queryString;
            }
            // Build headers with auth
            const requestHeaders = {
                "Content-Type": "application/json",
                ...headers,
            };
            if (auth) {
                switch (auth.type) {
                    case "bearer":
                        requestHeaders["Authorization"] = `Bearer ${auth.token}`;
                        break;
                    case "basic":
                        const credentials = Buffer.from(`${auth.username}:${auth.password}`).toString("base64");
                        requestHeaders["Authorization"] = `Basic ${credentials}`;
                        break;
                    case "apikey":
                        requestHeaders[auth.headerName || "X-API-Key"] = auth.token || "";
                        break;
                }
            }
            // Prepare body
            let requestBody;
            if (body && method !== "GET") {
                requestBody = JSON.stringify(body);
            }
            // Execute HTTP request
            const response = await httpClient.request({
                url: requestUrl,
                method,
                headers: requestHeaders,
                body: requestBody,
            });
            // Parse response
            let responseBody;
            try {
                responseBody = JSON.parse(response.body);
            }
            catch {
                responseBody = response.body;
            }
            const isError = response.statusCode >= 400;
            return {
                isError,
                content: [
                    {
                        type: "text",
                        text: typeof responseBody === "string" ? responseBody : JSON.stringify(responseBody, null, 2),
                    },
                ],
                structuredContent: {
                    statusCode: response.statusCode,
                    headers: response.headers,
                    body: responseBody,
                },
            };
        }
        catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            return {
                isError: true,
                content: [
                    {
                        type: "text",
                        text: `HTTP request failed: ${errorMessage}`,
                    },
                ],
            };
        }
    },
};
// ============================================================================
// EXPORT
// ============================================================================
export const tool = httpRequestTool;
//# sourceMappingURL=http-request.js.map