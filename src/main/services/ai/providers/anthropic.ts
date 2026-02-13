// ── Anthropic Provider ──────────────────────────────────────────────────
// Calls the Anthropic /v1/messages API for Claude models.
// Uses native Node 22+ fetch API.

import type { AiRawResult } from "./openaiCompatible";
import { AiProviderError } from "./openaiCompatible";

// ── Types ────────────────────────────────────────────────────────────────

interface AnthropicContentBlock {
  type: "text" | "tool_use";
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
}

interface AnthropicMessagesResponse {
  id: string;
  type: "message";
  role: "assistant";
  content: AnthropicContentBlock[];
  model: string;
  stop_reason: "end_turn" | "max_tokens" | "stop_sequence" | "tool_use" | null;
  stop_sequence: string | null;
  usage: {
    input_tokens: number;
    output_tokens: number;
  };
}

interface AnthropicErrorResponse {
  type: "error";
  error: {
    type: string;
    message: string;
  };
}

// ── Constants ────────────────────────────────────────────────────────────

const DEFAULT_BASE_URL = "https://api.anthropic.com";
const ANTHROPIC_VERSION = "2023-06-01";
const MAX_TOKENS = 8192;
const TIMEOUT_MS = 120_000; // 2 minutes

// ── Helpers ──────────────────────────────────────────────────────────────

/**
 * Builds the /v1/messages endpoint URL.
 */
function buildEndpoint(baseUrl: string): string {
  const normalized = (baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  if (normalized.endsWith("/v1/messages")) {
    return normalized;
  }
  if (normalized.endsWith("/v1")) {
    return `${normalized}/messages`;
  }
  return `${normalized}/v1/messages`;
}

/**
 * Parses an Anthropic-specific error response and throws a typed error.
 */
async function handleErrorResponse(response: Response): Promise<never> {
  let body = "";
  try {
    body = await response.text();
  } catch {
    // ignore read failures
  }

  let detail = "";
  let errorType = "";
  try {
    const parsed = JSON.parse(body) as AnthropicErrorResponse;
    detail = parsed.error?.message ?? body;
    errorType = parsed.error?.type ?? "";
  } catch {
    detail = body;
  }

  const status = response.status;

  switch (status) {
    case 400:
      throw new AiProviderError(
        `[Anthropic] Bad request (400): ${detail}. Error type: ${errorType}`,
        400,
        "anthropic",
        false
      );
    case 401:
      throw new AiProviderError(
        `[Anthropic] Authentication failed (401): Invalid API key. ${detail}`,
        401,
        "anthropic",
        false
      );
    case 403:
      throw new AiProviderError(
        `[Anthropic] Access denied (403): Your API key does not have permission for this resource. ${detail}`,
        403,
        "anthropic",
        false
      );
    case 404:
      throw new AiProviderError(
        `[Anthropic] Not found (404): The requested model or endpoint does not exist. ${detail}`,
        404,
        "anthropic",
        false
      );
    case 429:
      throw new AiProviderError(
        `[Anthropic] Rate limited (429): Too many requests. Please wait before retrying. ${detail}`,
        429,
        "anthropic",
        true
      );
    case 500:
    case 502:
    case 503:
      throw new AiProviderError(
        `[Anthropic] Server error (${status}): Anthropic is experiencing issues. ${detail}`,
        status,
        "anthropic",
        true
      );
    case 529:
      throw new AiProviderError(
        `[Anthropic] Overloaded (529): The API is temporarily overloaded. Please retry later. ${detail}`,
        529,
        "anthropic",
        true
      );
    default:
      throw new AiProviderError(
        `[Anthropic] HTTP ${status}: ${detail}`,
        status,
        "anthropic",
        status >= 500
      );
  }
}

// ── Main function ────────────────────────────────────────────────────────

/**
 * Calls the Anthropic /v1/messages API.
 *
 * @param baseUrl      - The provider base URL (defaults to https://api.anthropic.com)
 * @param apiKey       - The Anthropic API key (x-api-key header)
 * @param model        - Model identifier (e.g. "claude-sonnet-4-20250514")
 * @param systemPrompt - System prompt text (sent via the `system` parameter)
 * @param messages     - Conversation messages array (role: user/assistant)
 * @returns AiRawResult with text, optional requestId, and usage stats
 */
export async function callAnthropic(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: Array<{ role: string; content: string }>
): Promise<AiRawResult> {
  const endpoint = buildEndpoint(baseUrl);

  // Anthropic requires alternating user/assistant messages.
  // Filter to only user and assistant roles (system is handled separately).
  const conversationMessages = messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

  if (conversationMessages.length === 0) {
    throw new AiProviderError(
      "[Anthropic] No user or assistant messages provided.",
      undefined,
      "anthropic",
      false
    );
  }

  // Ensure conversation starts with a user message (Anthropic requirement)
  if (conversationMessages[0].role !== "user") {
    throw new AiProviderError(
      "[Anthropic] Conversation must start with a user message.",
      undefined,
      "anthropic",
      false
    );
  }

  const requestBody = {
    model,
    max_tokens: MAX_TOKENS,
    system: systemPrompt,
    messages: conversationMessages,
  };

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new AiProviderError(
        `[Anthropic] Request timed out after ${TIMEOUT_MS / 1000} seconds.`,
        undefined,
        "anthropic",
        true
      );
    }
    if (err instanceof TypeError) {
      throw new AiProviderError(
        `[Anthropic] Network error: Unable to reach ${endpoint}. Check your base URL and network connection. ${(err as Error).message}`,
        undefined,
        "anthropic",
        true
      );
    }
    throw new AiProviderError(
      `[Anthropic] Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
      undefined,
      "anthropic",
      false
    );
  }

  if (!response.ok) {
    await handleErrorResponse(response);
  }

  let data: AnthropicMessagesResponse;
  try {
    data = (await response.json()) as AnthropicMessagesResponse;
  } catch {
    throw new AiProviderError(
      "[Anthropic] Failed to parse JSON response from Anthropic.",
      response.status,
      "anthropic",
      false
    );
  }

  // Extract text from content blocks
  if (!data.content || data.content.length === 0) {
    throw new AiProviderError(
      "[Anthropic] Response contained no content blocks.",
      response.status,
      "anthropic",
      false
    );
  }

  const textBlocks = data.content.filter(
    (block): block is AnthropicContentBlock & { text: string } =>
      block.type === "text" && typeof block.text === "string"
  );

  if (textBlocks.length === 0) {
    throw new AiProviderError(
      "[Anthropic] Response contained no text content blocks.",
      response.status,
      "anthropic",
      false
    );
  }

  // Concatenate all text blocks (usually there is just one)
  const text = textBlocks.map((b) => b.text).join("\n\n");

  // Extract request ID from headers
  const requestId =
    response.headers.get("request-id") ??
    response.headers.get("x-request-id") ??
    data.id ??
    undefined;

  // Warn if max_tokens was hit
  if (data.stop_reason === "max_tokens") {
    // We still return the text but the caller may want to know
    // it was truncated. We include a note at the end.
    return {
      text:
        text +
        "\n\n[WARNING: Response was truncated because it reached the maximum token limit.]",
      requestId,
      usage: {
        prompt_tokens: data.usage.input_tokens,
        completion_tokens: data.usage.output_tokens,
        total_tokens: data.usage.input_tokens + data.usage.output_tokens,
      },
    };
  }

  return {
    text,
    requestId,
    usage: {
      prompt_tokens: data.usage.input_tokens,
      completion_tokens: data.usage.output_tokens,
      total_tokens: data.usage.input_tokens + data.usage.output_tokens,
    },
  };
}
