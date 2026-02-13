// ── Arduino Code Preprocessor ─────────────────────────────────────────────
// Preprocesses Arduino/C++ source code before parsing:
//   1. Strip single-line comments (//)
//   2. Strip multi-line comments (/* ... */)
//   3. Extract and remove #include directives (store library names)
//   4. Extract and process #define directives (simple token replacement)
//   5. Return processed code + defines map + includes list

// ── Public interface ──────────────────────────────────────────────────────

export interface PreprocessResult {
  /** Preprocessed source code with comments stripped and defines expanded */
  code: string;
  /** Map of #define names to their replacement values */
  defines: Map<string, string>;
  /** List of included library/file names */
  includes: string[];
}

/**
 * Preprocesses Arduino source code for parsing.
 *
 * Handles:
 * - Stripping single-line (//) and multi-line comments
 * - Extracting #include <lib> and #include "file" directives
 * - Processing #define NAME value directives with token replacement
 * - Preserving string literals from modification
 * - Handling #ifdef / #ifndef / #endif blocks (treated as always-defined)
 *
 * @param source - Raw Arduino C++ source code
 * @returns PreprocessResult with cleaned code, defines map, and includes list
 */
export function preprocess(source: string): PreprocessResult {
  const defines = new Map<string, string>();
  const includes: string[] = [];

  // Phase 1: Strip comments (preserving string literals)
  let code = stripComments(source);

  // Phase 2: Extract #include directives
  code = extractIncludes(code, includes);

  // Phase 3: Extract #define directives
  code = extractDefines(code, defines);

  // Phase 4: Apply define substitutions
  code = applyDefines(code, defines);

  // Phase 5: Strip any remaining preprocessor directives (#ifdef, #ifndef, #endif, #else, #pragma)
  code = stripRemainingDirectives(code);

  // Phase 6: Collapse multiple blank lines and trim
  code = collapseBlankLines(code);

  return { code, defines, includes };
}

// ── Comment stripping ─────────────────────────────────────────────────────

/**
 * Strips single-line and multi-line comments while preserving string literals.
 * Handles:
 *   - Single-line comments: // ... until end of line
 *   - Multi-line comments: / * ... * / (can span lines)
 *   - Double-quoted string literals: "..." with escape sequences
 *   - Single-quoted char literals: '...' with escape sequences
 */
function stripComments(source: string): string {
  const result: string[] = [];
  let i = 0;
  const len = source.length;

  while (i < len) {
    // Check for double-quoted string literal
    if (source[i] === '"') {
      const start = i;
      i++; // skip opening quote
      while (i < len && source[i] !== '"') {
        if (source[i] === '\\') {
          i++; // skip escaped character
        }
        i++;
      }
      if (i < len) i++; // skip closing quote
      result.push(source.slice(start, i));
      continue;
    }

    // Check for single-quoted char literal
    if (source[i] === "'") {
      const start = i;
      i++; // skip opening quote
      while (i < len && source[i] !== "'") {
        if (source[i] === '\\') {
          i++; // skip escaped character
        }
        i++;
      }
      if (i < len) i++; // skip closing quote
      result.push(source.slice(start, i));
      continue;
    }

    // Check for single-line comment
    if (i + 1 < len && source[i] === '/' && source[i + 1] === '/') {
      // Skip until end of line
      while (i < len && source[i] !== '\n') {
        i++;
      }
      // Keep the newline to preserve line numbers
      continue;
    }

    // Check for multi-line comment
    if (i + 1 < len && source[i] === '/' && source[i + 1] === '*') {
      i += 2; // skip /*
      while (i + 1 < len && !(source[i] === '*' && source[i + 1] === '/')) {
        // Preserve newlines for line number accuracy
        if (source[i] === '\n') {
          result.push('\n');
        }
        i++;
      }
      if (i + 1 < len) i += 2; // skip */
      continue;
    }

    result.push(source[i]);
    i++;
  }

  return result.join('');
}

// ── Include extraction ────────────────────────────────────────────────────

/**
 * Extracts #include directives and removes them from the source.
 * Supports both angle-bracket (#include <Wire.h>) and double-quote (#include "mylib.h") forms.
 */
function extractIncludes(source: string, includes: string[]): string {
  const includeAngleRe = /^\s*#\s*include\s*<([^>]+)>\s*$/gm;
  const includeQuoteRe = /^\s*#\s*include\s*"([^"]+)"\s*$/gm;

  let code = source;

  // Extract angle-bracket includes
  let match: RegExpExecArray | null;
  while ((match = includeAngleRe.exec(code)) !== null) {
    const libName = match[1].trim();
    if (!includes.includes(libName)) {
      includes.push(libName);
    }
  }

  // Extract double-quote includes
  while ((match = includeQuoteRe.exec(code)) !== null) {
    const fileName = match[1].trim();
    if (!includes.includes(fileName)) {
      includes.push(fileName);
    }
  }

  // Remove all include lines
  code = code.replace(/^\s*#\s*include\s*[<"][^>"]+[>"]\s*$/gm, '');

  return code;
}

// ── Define extraction ─────────────────────────────────────────────────────

/**
 * Extracts #define directives and removes them from the source.
 * Supports:
 *   - Simple value defines: #define LED_PIN 13
 *   - Expression defines: #define HALF_DELAY (BLINK_DELAY / 2)
 *   - Empty defines: #define DEBUG (stored with value "1")
 * Does NOT support function-like macros (#define MAX(a,b) ...)
 */
function extractDefines(source: string, defines: Map<string, string>): string {
  // Match #define NAME [value] where value can span multiple lines with backslash continuation
  const defineRe = /^\s*#\s*define\s+([A-Za-z_]\w*)\s*(.*?)(?:\\[ \t]*\n.*?)*$/gm;

  let code = source;

  let match: RegExpExecArray | null;
  while ((match = defineRe.exec(code)) !== null) {
    const name = match[1];
    let value = match[2].trim();

    // Handle backslash line continuation
    value = value.replace(/\\\s*\n\s*/g, ' ').trim();

    // If no value, treat as flag define with value "1"
    if (value === '') {
      value = '1';
    }

    // Skip function-like macros (those with parentheses immediately after name)
    if (value.startsWith('(') && match[0].includes(name + '(')) {
      continue;
    }

    defines.set(name, value);
  }

  // Remove all #define lines (including multiline defines with backslash)
  code = code.replace(/^\s*#\s*define\s+[A-Za-z_]\w*(?:\s+.*?)?(?:\\[ \t]*\n.*?)*$/gm, '');

  return code;
}

// ── Define application ────────────────────────────────────────────────────

/**
 * Applies #define substitutions throughout the code.
 * Replaces whole-word occurrences of define names with their values.
 * Handles recursive expansion (up to 10 passes to resolve chained defines).
 * Preserves string literals from substitution.
 */
function applyDefines(source: string, defines: Map<string, string>): string {
  if (defines.size === 0) return source;

  let code = source;

  // Sort defines by length (longest first) to avoid partial replacements
  const sortedNames = Array.from(defines.keys()).sort((a, b) => b.length - a.length);

  // Apply up to 10 passes for recursive defines
  const maxPasses = 10;
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;

    for (const name of sortedNames) {
      const value = defines.get(name)!;
      // Match whole-word occurrences only, not inside strings
      const re = new RegExp(`\\b${escapeRegex(name)}\\b`, 'g');

      const newCode = replaceOutsideStrings(code, re, value);
      if (newCode !== code) {
        code = newCode;
        changed = true;
      }
    }

    if (!changed) break;
  }

  return code;
}

/**
 * Replaces regex matches in source code while preserving string/char literals.
 */
function replaceOutsideStrings(source: string, regex: RegExp, replacement: string): string {
  const result: string[] = [];
  let i = 0;
  const len = source.length;

  while (i < len) {
    // Check for string literal
    if (source[i] === '"') {
      const start = i;
      i++;
      while (i < len && source[i] !== '"') {
        if (source[i] === '\\') i++;
        i++;
      }
      if (i < len) i++;
      result.push(source.slice(start, i));
      continue;
    }

    // Check for char literal
    if (source[i] === "'") {
      const start = i;
      i++;
      while (i < len && source[i] !== "'") {
        if (source[i] === '\\') i++;
        i++;
      }
      if (i < len) i++;
      result.push(source.slice(start, i));
      continue;
    }

    // Find next string/char literal boundary
    let nextString = len;
    for (let j = i; j < len; j++) {
      if (source[j] === '"' || source[j] === "'") {
        nextString = j;
        break;
      }
    }

    // Process the segment before the next string literal
    const segment = source.slice(i, nextString);
    result.push(segment.replace(regex, replacement));
    i = nextString;
  }

  return result.join('');
}

// ── Remaining directive stripping ─────────────────────────────────────────

/**
 * Strips remaining preprocessor directives that we don't fully process:
 * #ifdef, #ifndef, #if, #else, #elif, #endif, #pragma, #undef, #error, #warning
 *
 * Content inside conditional blocks is kept (we assume all conditions are true).
 */
function stripRemainingDirectives(source: string): string {
  return source.replace(
    /^\s*#\s*(?:ifdef|ifndef|if|else|elif|endif|pragma|undef|error|warning)\b.*$/gm,
    ''
  );
}

// ── Utility functions ─────────────────────────────────────────────────────

/**
 * Collapses sequences of 3+ blank lines into 2 blank lines and trims trailing whitespace.
 */
function collapseBlankLines(source: string): string {
  // Replace 3+ consecutive newlines with 2
  let code = source.replace(/\n{3,}/g, '\n\n');
  // Trim leading/trailing whitespace
  code = code.trim();
  return code;
}

/**
 * Escapes special regex characters in a string.
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
