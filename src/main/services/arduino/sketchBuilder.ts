import { mkdirSync, writeFileSync } from "fs";
import { join } from "path";
import { getSketchesPath } from "../../utils/paths";
import { runCliCommand } from "./arduinoCli";
import { log } from "../../utils/log";

const FQBN = "esp32:esp32:featheresp32";

export async function buildAndUpload(opts: {
  code: string;
  portPath: string;
  cliPath: string;
  onOutput?: (line: string) => void;
}): Promise<{ success: boolean; log: string }> {
  const { code, portPath, cliPath, onOutput } = opts;
  const lines: string[] = [];
  const emit = (line: string) => { lines.push(line); onOutput?.(line); };

  try {
    // Create sketch directory
    const sketchDir = join(getSketchesPath(), "CircuitPilotSketch");
    const buildDir = join(getSketchesPath(), "build");
    mkdirSync(sketchDir, { recursive: true });
    mkdirSync(buildDir, { recursive: true });

    // Write sketch file
    const sketchPath = join(sketchDir, "CircuitPilotSketch.ino");
    writeFileSync(sketchPath, code, "utf-8");
    emit(`Sketch written to ${sketchPath}`);

    // Compile
    emit("Compiling...");
    const compileResult = await runCliCommand(cliPath, [
      "compile",
      "--fqbn", FQBN,
      "--output-dir", buildDir,
      sketchDir,
    ], emit);

    if (compileResult.code !== 0) {
      emit("Compilation failed!");
      return { success: false, log: lines.join("\n") };
    }
    emit("Compilation successful.");

    // Upload
    emit(`Uploading to ${portPath}...`);
    const uploadResult = await runCliCommand(cliPath, [
      "upload",
      "-p", portPath,
      "--fqbn", FQBN,
      "--input-dir", buildDir,
      sketchDir,
    ], emit);

    if (uploadResult.code !== 0) {
      emit("Upload failed!");
      return { success: false, log: lines.join("\n") };
    }

    emit("Upload successful!");
    return { success: true, log: lines.join("\n") };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    emit(`Error: ${msg}`);
    return { success: false, log: lines.join("\n") };
  }
}
