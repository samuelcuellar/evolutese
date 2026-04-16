import { logger, type Connector, type ConnectorExecutionContext } from "../shared/index";

export interface ApiActionParams {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
}

export class ApiConnector implements Connector<ApiActionParams> {
  async execute(params: ApiActionParams, context?: ConnectorExecutionContext): Promise<unknown> {
    const { url, method = "GET", headers, body } = params;
    if (!url) {
      throw new Error("API connector requires a 'url'");
    }

    logger.info("[ApiConnector] Performing HTTP request", {
      url,
      method,
      agent: context?.agent,
      action: context?.action,
    });

    const response = await fetch(url, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      return response.json();
    }
    return response.text();
  }

  async test(config?: Record<string, unknown>): Promise<{ success: boolean; message?: string }> {
    const url = (config?.baseUrl || config?.url) as string | undefined;
    if (!url) {
      logger.warn(`[ApiConnector] Connection test failed: Missing url`);
      return { success: false, message: "Missing baseUrl or url in configuration" };
    }

    try {
      logger.info(`[ApiConnector] Testing connection via HEAD request to ${url}`);
      const response = await fetch(url, {
        method: "HEAD", // Try HEAD first to save bandwidth
        headers: config?.headers as Record<string, string> | undefined,
      });

      if (response.ok) {
        logger.info(`[ApiConnector] Connection test successful for ${url}`);
        return { success: true, message: `Successfully connected to ${url}` };
      }
      logger.warn(`[ApiConnector] Connection test returned status ${response.status}`, { url, status: response.status });
      return { success: false, message: `Connected but received status: ${response.status} ${response.statusText}` };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`[ApiConnector] Connection test failed for ${url}`, { error: message });
      return { success: false, message: `Connection failed: ${message}` };
    }
  }
}

const apiConnector = new ApiConnector();
export default apiConnector;
