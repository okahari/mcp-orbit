/**
 * Generic HTTP Client Utility
 *
 * Pure HTTP logic without MCP-specific types.
 * Used by providers (kraken-api, etc.) for making HTTP requests.
 */
import { request } from "undici";
// ============================================================================
// HTTP CLIENT
// ============================================================================
export class HTTPClient {
    defaultTimeout = 30000; // 30 seconds
    defaultMaxSize = 10 * 1024 * 1024; // 10 MB
    /**
     * Execute HTTP request with timeout and size limits
     */
    async request(config) {
        const timeout = config.timeout || this.defaultTimeout;
        const maxSize = config.maxResponseSize || this.defaultMaxSize;
        try {
            // Execute request with timeout
            const response = await request(config.url, {
                method: config.method,
                headers: config.headers,
                body: config.body,
                signal: AbortSignal.timeout(timeout),
            });
            // Read body with size limit
            const chunks = [];
            let totalSize = 0;
            for await (const chunk of response.body) {
                totalSize += chunk.length;
                if (totalSize > maxSize) {
                    throw new Error(`Response size exceeded ${maxSize} bytes`);
                }
                chunks.push(chunk);
            }
            // Convert headers to Record<string, string>
            const headers = {};
            for (const [key, value] of Object.entries(response.headers)) {
                headers[key] = Array.isArray(value) ? value[0] : value || "";
            }
            return {
                statusCode: response.statusCode,
                headers,
                body: Buffer.concat(chunks).toString("utf-8"),
            };
        }
        catch (error) {
            if (error instanceof Error) {
                throw error;
            }
            throw new Error(`HTTP request failed: ${String(error)}`);
        }
    }
}
// Singleton instance
export const httpClient = new HTTPClient();
//# sourceMappingURL=http-client.js.map