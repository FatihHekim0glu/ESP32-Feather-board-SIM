// ── OpenAI-Compatible Provider ──────────────────────────────────────────
// Calls any /v1/chat/completions endpoint (OpenAI, Azure, LM Studio, etc.)
// Uses native Node 22+ fetch API.

// ── Types ────────────────────────────────────────────────────────────────

export interface AiRawResult {
  text: string;
  requestId?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAiChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: { role: string; content: string };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

interface OpenAiErrorResponse {
  error?: {
    message?: string;
    type?: string;
    code?: string;
  };
}

// ── Error class ──────────────────────────────────────────────────────────

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number | undefined,
    public readonly providerName: string,
    public readonly retryable: boolean
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────

/**
 * Normalizes the base URL so the endpoint is always
 * `<baseUrl>/v1/chat/completions` regardless of whether the caller
 * already appended `/v1`.
 */
function buildEndpoint(baseUrl: string): string {
  let normalized = baseUrl.replace(/\/+$/, ""); // strip trailing slashes
  if (normalized.endsWith("/v1")) {
    return `${normalized}/chat/completions`;
  }
  if (normalized.endsWith("/v1/chat/completions")) {
    return normalized;
  }
  if (normalized.endsWith("/chat/completions")) {
    return normalized;
  }
  return `${normalized}/v1/chat/completions`;
}

/**
 * Parses a provider-specific error body and throws a typed error.
 */
async function handleErrorResponse(
  response: Response,
  providerName: string
): Promise<never> {
  let body = "";
  try {
    body = await response.text();
  } catch {
    // ignore read failures
  }

  let detail = "";
  try {
    const parsed = JSON.parse(body) as OpenAiErrorResponse;
    detail = parsed.error?.message ?? body;
  } catch {
    detail = body;
  }

  const status = response.status;

  switch (status) {
    case 401:
      throw new AiProviderError(
        `[${providerName}] Authentication failed (401): Invalid or missing API key. ${detail}`,
        401,
        providerName,
        false
      );
    case 403:
      throw new AiProviderError(
        `[${providerName}] Access denied (403): ${detail}`,
        403,
        providerName,
        false
      );
    case 404:
      throw new AiProviderError(
        `[${providerName}] Endpoint not found (404): Check your base URL and model name. ${detail}`,
        404,
        providerName,
        false
      );
    case 429:
      throw new AiProviderError(
        `[${providerName}] Rate limited (429): Too many requests. Please wait before retrying. ${detail}`,
        429,
        providerName,
        true
      );
    case 500:
    case 502:
    case 503:
      throw new AiProviderError(
        `[${providerName}] Server error (${status}): The provider is experiencing issues. ${detail}`,
        status,
        providerName,
        true
      );
    default:
      throw new AiProviderError(
        `[${providerName}] HTTP ${status}: ${detail}`,
        status,
        providerName,
        status >= 500
      );
  }
}

// ── Main function ────────────────────────────────────────────────────────

/**
 * Calls an OpenAI-compatible /v1/chat/completions endpoint.
 *
 * @param baseUrl  - The provider base URL (e.g. "https://api.openai.com")
 * @param apiKey   - The bearer token
 * @param model    - Model identifier (e.g. "gpt-4o")
 * @param messages - Conversation messages array
 * @returns AiRawResult with text, optional requestId, and usage stats
 */
export async function callOpenAiCompatible(
  baseUrl: string,
  apiKey: string,
  model: string,
  messages: Array<{ role: string; content: string }>
): Promise<AiRawResult> {
  const endpoint = buildEndpoint(baseUrl);

  const requestBody = {
    model,
    messages,
    temperature: 0.7,
  };

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(120_000), // 2 minute timeout
    });
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new AiProviderError(
        "[OpenAI-Compatible] Request timed out after 120 seconds.",
        undefined,
        "openaiCompatible",
        true
      );
    }
    if (err instanceof TypeError) {
      throw new AiProviderError(
        `[OpenAI-Compatible] Network error: Unable to reach ${endpoint}. Check your base URL and network connection. ${(err as Error).message}`,
        undefined,
        "openaiCompatible",
        true
      );
    }
    throw new AiProviderError(
      `[OpenAI-Compatible] Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
      undefined,
      "openaiCompatible",
      false
    );
  }

  if (!response.ok) {
    await handleErrorResponse(response, "OpenAI-Compatible");
  }

  let data: OpenAiChatCompletionResponse;
  try {
    data = (await response.json()) as OpenAiChatCompletionResponse;
  } catch {
    throw new AiProviderError(
      "[OpenAI-Compatible] Failed to parse JSON response from provider.",
      response.status,
      "openaiCompatible",
      false
    );
  }

  if (!data.choices || data.choices.length === 0) {
    throw new AiProviderError(
      "[OpenAI-Compatible] Response contained no choices. The model may have refused the request.",
      response.status,
      "openaiCompatible",
      false
    );
  }

  const assistantContent = data.choices[0].message?.content;
  if (typeof assistantContent !== "string") {
    throw new AiProviderError(
      "[OpenAI-Compatible] Response choice did not contain a text message.",
      response.status,
      "openaiCompatible",
      false
    );
  }

  // Extract request ID from headers (OpenAI uses x-request-id)
  const requestId =
    response.headers.get("x-request-id") ??
    response.headers.get("x-ms-request-id") ??
    data.id ??
    undefined;

  return {
    text: assistantContent,
    requestId,
    usage: data.usage
      ? {
          prompt_tokens: data.usage.prompt_tokens,
          completion_tokens: data.usage.completion_tokens,
          total_tokens: data.usage.total_tokens,
        }
      : undefined,
  };
}
