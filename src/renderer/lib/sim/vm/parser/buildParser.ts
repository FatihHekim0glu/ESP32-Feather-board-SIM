// This script runs as postinstall to compile the Peggy grammar.
// For now it creates a stub parser until the grammar is written in Phase 5.
import { writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const dir = typeof __dirname !== "undefined"
  ? __dirname
  : dirname(fileURLToPath(import.meta.url));

const stub = `// Auto-generated parser stub - will be replaced by Peggy output in Phase 5
export function parse(input) {
  throw new Error("Arduino parser not yet implemented. Grammar will be compiled in Phase 5.");
}
`;

try {
  writeFileSync(join(dir, "generatedParser.ts"), stub, "utf-8");
  console.log("[buildParser] Wrote stub generatedParser.ts");
} catch (e) {
  console.warn("[buildParser] Could not write generatedParser.ts:", e);
}
