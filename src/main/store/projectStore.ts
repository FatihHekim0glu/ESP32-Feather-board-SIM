import { readFile, writeFile } from "fs/promises";
import { log } from "../utils/log";

export async function saveProject(state: unknown, filePath: string): Promise<void> {
  await writeFile(filePath, JSON.stringify(state, null, 2), "utf-8");
  log(`Project saved to ${filePath}`);
}

export async function loadProject(filePath: string): Promise<unknown> {
  const data = await readFile(filePath, "utf-8");
  log(`Project loaded from ${filePath}`);
  return JSON.parse(data);
}
