import { execFile, spawn } from "child_process";
import { existsSync } from "fs";
import { join } from "path";
import { getToolchainsPath, getResourcesPath } from "../../utils/paths";
import { log, error as logError } from "../../utils/log";

function getCliName(): string {
  return process.platform === "win32" ? "arduino-cli.exe" : "arduino-cli";
}

export async function findArduinoCli(userPath?: string): Promise<string | null> {
  // 1. User-configured path
  if (userPath && existsSync(userPath)) return userPath;

  // 2. Bundled in resources
  const bundled = join(getResourcesPath(), "arduino-cli", getCliName());
  if (existsSync(bundled)) return bundled;

  // 3. Downloaded to toolchains
  const downloaded = join(getToolchainsPath(), "arduino-cli", getCliName());
  if (existsSync(downloaded)) return downloaded;

  // 4. On system PATH
  return new Promise((resolve) => {
    execFile(process.platform === "win32" ? "where" : "which", ["arduino-cli"], (err, stdout) => {
      if (err || !stdout.trim()) resolve(null);
      else resolve(stdout.trim().split("\n")[0]);
    });
  });
}

export async function runCliCommand(
  cliPath: string,
  args: string[],
  onOutput?: (line: string) => void
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const proc = spawn(cliPath, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (data: Buffer) => {
      const text = data.toString();
      stdout += text;
      if (onOutput) text.split("\n").filter(Boolean).forEach(onOutput);
    });

    proc.stderr.on("data", (data: Buffer) => {
      const text = data.toString();
      stderr += text;
      if (onOutput) text.split("\n").filter(Boolean).forEach(onOutput);
    });

    proc.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    proc.on("error", (err) => {
      logError("CLI spawn error:", err);
      resolve({ code: 1, stdout, stderr: err.message });
    });
  });
}

export async function downloadArduinoCli(
  onProgress?: (msg: string) => void
): Promise<string> {
  const { createWriteStream, mkdirSync } = await import("fs");
  const { pipeline } = await import("stream/promises");
  const { join: pathJoin } = await import("path");
  const { createGunzip } = await import("zlib");

  const platform = process.platform === "win32" ? "Windows" : process.platform === "darwin" ? "macOS" : "Linux";
  const arch = process.arch === "arm64" ? "ARM64" : "64bit";
  const ext = process.platform === "win32" ? "zip" : "tar.gz";
  const version = "1.1.1"; // Pin to known good version

  const url = `https://github.com/arduino/arduino-cli/releases/download/v${version}/arduino-cli_${version}_${platform}_${arch}.${ext}`;

  onProgress?.(`Downloading arduino-cli v${version} for ${platform} ${arch}...`);

  const destDir = pathJoin(getToolchainsPath(), "arduino-cli");
  mkdirSync(destDir, { recursive: true });

  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Download failed: ${resp.status} ${resp.statusText}`);

  const destPath = pathJoin(destDir, getCliName());

  if (ext === "zip") {
    // Windows: download zip and extract
    const zipPath = pathJoin(destDir, "arduino-cli.zip");
    const writer = createWriteStream(zipPath);
    // @ts-expect-error ReadableStream compatibility
    await pipeline(resp.body, writer);
    onProgress?.("Extracting...");
    // Use PowerShell to extract on Windows
    const { execSync } = await import("child_process");
    execSync(`powershell -command "Expand-Archive -Force -Path '${zipPath}' -DestinationPath '${destDir}'"`, { stdio: "ignore" });
  } else {
    // macOS/Linux: download tar.gz and extract
    const tarPath = pathJoin(destDir, "arduino-cli.tar.gz");
    const writer = createWriteStream(tarPath);
    // @ts-expect-error ReadableStream compatibility
    await pipeline(resp.body, writer);
    onProgress?.("Extracting...");
    const { execSync } = await import("child_process");
    execSync(`tar -xzf "${tarPath}" -C "${destDir}"`, { stdio: "ignore" });
    execSync(`chmod +x "${destPath}"`, { stdio: "ignore" });
  }

  onProgress?.("Arduino CLI installed successfully.");
  log(`Arduino CLI downloaded to: ${destPath}`);
  return destPath;
}
