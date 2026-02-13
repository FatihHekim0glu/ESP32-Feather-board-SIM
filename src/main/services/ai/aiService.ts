// ── AI Service Orchestrator ─────────────────────────────────────────────
// Ties together settings, providers, prompt building, and schema
// validation into a single `aiGenerate` call used by the IPC layer.

import { getSettings } from "../../store/settingsStore";
import { callOpenAiCompatible } from "./providers/openaiCompatible";
import { callAnthropic } from "./providers/anthropic";
import { buildSystemPrompt } from "./promptBuilder";
import { validateAiPlan } from "./schema";
import { log, warn, error as logError } from "../../utils/log";

// ── Types ────────────────────────────────────────────────────────────────

export interface AiGenerateRequest {
  userPrompt: string;
  projectSnapshot: unknown;
}

export interface AiGenerateResult {
  ok: boolean;
  plan?: unknown;
  rawText?: string;
  error?: string;
  validationErrors?: string[];
}

// ── Conversation history ────────────────────────────────────────────────

/**
 * In-memory conversation history for multi-turn context.
 * We keep the last MAX_HISTORY_TURNS user/assistant pairs.
 */
const MAX_HISTORY_TURNS = 6; // 6 pairs = 12 messages

interface HistoryMessage {
  role: "user" | "assistant";
  content: string;
}

let conversationHistory: HistoryMessage[] = [];

/**
 * Appends a message to the conversation history and trims to max length.
 */
function pushHistory(msg: HistoryMessage): void {
  conversationHistory.push(msg);
  // Trim to keep only the last N turns (2 messages per turn)
  const maxMessages = MAX_HISTORY_TURNS * 2;
  if (conversationHistory.length > maxMessages) {
    conversationHistory = conversationHistory.slice(-maxMessages);
  }
}

/**
 * Returns the current conversation history as a message array.
 */
function getHistory(): HistoryMessage[] {
  return [...conversationHistory];
}

/**
 * Clears the conversation history. Useful when starting a new project.
 */
export function clearConversationHistory(): void {
  conversationHistory = [];
  log("AI conversation history cleared.");
}

// ── JSON extraction ─────────────────────────────────────────────────────

/**
 * Attempts to extract a JSON object from the AI response text.
 * Handles cases where the AI wraps the JSON in markdown code blocks,
 * or includes preamble/postamble text around the JSON.
 *
 * @param text - Raw text from the AI provider
 * @returns The parsed JSON object, or null if extraction fails
 */
function extractJson(text: string): unknown | null {
  // Strategy 1: Try parsing the entire text as JSON directly
  try {
    return JSON.parse(text);
  } catch {
    // Not pure JSON, try other strategies
  }

  // Strategy 2: Extract from markdown code blocks (```json ... ``` or ``` ... ```)
  const codeBlockMatch = text.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1]);
    } catch {
      // Code block content is not valid JSON
    }
  }

  // Strategy 3: Find the first { and last } and try to parse that substring
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const jsonCandidate = text.substring(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(jsonCandidate);
    } catch {
      // Not valid JSON even after extraction
    }
  }

  // Strategy 4: Try trimming whitespace and common wrapping patterns
  const trimmed = text.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      return JSON.parse(trimmed);
    } catch {
      // Still not valid
    }
  }

  return null;
}

// ── Default provider settings ───────────────────────────────────────────

const DEFAULT_BASE_URLS: Record<string, string> = {
  anthropic: "https://api.anthropic.com",
  openaiCompatible: "https://api.openai.com",
};

const DEFAULT_MODELS: Record<string, string> = {
  anthropic: "claude-sonnet-4-20250514",
  openaiCompatible: "gpt-4o",
};

// ── Main orchestrator ───────────────────────────────────────────────────

/**
 * Generates a circuit plan using the configured AI provider.
 *
 * 1. Reads settings to determine provider, API key, model, base URL.
 * 2. Builds the system prompt from the project snapshot.
 * 3. Assembles messages array with conversation history + new user prompt.
 * 4. Calls the appropriate provider.
 * 5. Extracts and validates JSON from the response.
 * 6. Returns the result.
 *
 * @param req - The generation request with user prompt and project snapshot
 * @returns AiGenerateResult with the plan or error information
 */
export async function aiGenerate(
  req: AiGenerateRequest
): Promise<AiGenerateResult> {
  // ── Step 1: Get settings ────────────────────────────────────────────
  const settings = getSettings();
  const provider = settings.aiProvider || "anthropic";
  const apiKey = settings.aiApiKey;
  const model = settings.aiModel || DEFAULT_MODELS[provider] || "";
  const baseUrl = settings.aiBaseUrl || DEFAULT_BASE_URLS[provider] || "";

  if (!apiKey) {
    return {
      ok: false,
      error:
        "No API key configured. Please set your API key in Settings before using the AI assistant.",
    };
  }

  if (!model) {
    return {
      ok: false,
      error:
        "No AI model configured. Please set a model name in Settings.",
    };
  }

  // ── Step 2: Build system prompt ─────────────────────────────────────
  const snapshot = req.projectSnapshot as {
    placements: any[];
    wires: any[];
    inventoryUsed: Record<string, number>;
  };

  // Provide safe defaults if the snapshot is incomplete
  const safeSnapshot = {
    placements: snapshot?.placements ?? [],
    wires: snapshot?.wires ?? [],
    inventoryUsed: snapshot?.inventoryUsed ?? {},
  };

  const systemPrompt = buildSystemPrompt(safeSnapshot);

  // ── Step 3: Build messages array ────────────────────────────────────
  const history = getHistory();

  // For OpenAI-compatible: system prompt goes as first message
  // For Anthropic: system prompt is a separate parameter
  const userMessage: HistoryMessage = {
    role: "user",
    content: req.userPrompt,
  };

  log(
    `AI generate: provider=${provider}, model=${model}, historyLen=${history.length}, promptLen=${req.userPrompt.length}`
  );

  // ── Step 4: Call provider ───────────────────────────────────────────
  let rawText: string;

  try {
    if (provider === "anthropic") {
      // Anthropic: system prompt is separate, messages are user/assistant only
      const messages = [...history, userMessage];
      const result = await callAnthropic(
        baseUrl,
        apiKey,
        model,
        systemPrompt,
        messages
      );
      rawText = result.text;
      if (result.usage) {
        log(
          `AI usage: prompt=${(result.usage as any).prompt_tokens}, completion=${(result.usage as any).completion_tokens}, total=${(result.usage as any).total_tokens}`
        );
      }
    } else {
      // OpenAI-compatible: system prompt is the first message
      const messages = [
        { role: "system", content: systemPrompt },
        ...history,
        userMessage,
      ];
      const result = await callOpenAiCompatible(baseUrl, apiKey, model, messages);
      rawText = result.text;
      if (result.usage) {
        log(
          `AI usage: prompt=${result.usage.prompt_tokens}, completion=${result.usage.completion_tokens}, total=${result.usage.total_tokens}`
        );
      }
    }
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : String(err);
    logError("AI provider call failed:", message);
    return {
      ok: false,
      error: message,
      rawText: undefined,
    };
  }

  // ── Step 5: Extract and validate JSON ───────────────────────────────
  const parsed = extractJson(rawText);

  if (parsed === null) {
    warn("AI response did not contain valid JSON. Raw text length:", rawText.length);
    // Still save to history for context continuity
    pushHistory(userMessage);
    pushHistory({ role: "assistant", content: rawText });
    return {
      ok: false,
      error:
        "The AI response did not contain valid JSON. This may indicate the model did not follow the required format. Please try again.",
      rawText,
    };
  }

  // Validate against the schema
  const validation = validateAiPlan(parsed);

  if (!validation.valid) {
    warn(
      "AI response JSON failed schema validation:",
      validation.errors.length,
      "errors"
    );
    // Still save to history
    pushHistory(userMessage);
    pushHistory({ role: "assistant", content: rawText });
    return {
      ok: false,
      error: `AI response failed schema validation with ${validation.errors.length} error(s).`,
      rawText,
      plan: parsed, // Return the parsed plan so the UI can show partial results
      validationErrors: validation.errors,
    };
  }

  // ── Step 6: Success ─────────────────────────────────────────────────
  log("AI plan generated and validated successfully.");

  // Update conversation history
  pushHistory(userMessage);
  pushHistory({ role: "assistant", content: rawText });

  return {
    ok: true,
    plan: parsed,
    rawText,
  };
}
