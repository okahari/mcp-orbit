/**
 * Generic HTTP Client Utility
 *
 * Pure HTTP logic without MCP-specific types.
 * Used by providers (kraken-api, etc.) for making HTTP requests.
 */
export interface HTTPClientConfig {
    url: string;
    method: "GET" | "POST" | "PUT" | "DELETE";
    headers?: Record<string, string>;
    body?: string;
    timeout?: number;
    maxResponseSize?: number;
}
export interface HTTPClientResponse {
    statusCode: number;
    headers: Record<string, string>;
    body: string;
}
export declare class HTTPClient {
    private defaultTimeout;
    private defaultMaxSize;
    /**
     * Execute HTTP request with timeout and size limits
     */
    request(config: HTTPClientConfig): Promise<HTTPClientResponse>;
}
export declare const httpClient: HTTPClient;
//# sourceMappingURL=http-client.d.ts.map