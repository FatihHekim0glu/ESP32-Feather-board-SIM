import { app } from "electron";
import { join } from "path";

export function getUserDataPath(): string {
  return app.getPath("userData");
}

export function getTempPath(): string {
  return app.getPath("temp");
}

export function getResourcesPath(): string {
  return process.resourcesPath ?? join(app.getAppPath(), "resources");
}

export function getSketchesPath(): string {
  return join(getUserDataPath(), "sketches");
}

export function getToolchainsPath(): string {
  return join(getUserDataPath(), "toolchains");
}
