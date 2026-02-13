const PREFIX = "[CircuitPilot]";

export function log(...args: unknown[]): void {
  console.log(PREFIX, ...args);
}

export function warn(...args: unknown[]): void {
  console.warn(PREFIX, "[WARN]", ...args);
}

export function error(...args: unknown[]): void {
  console.error(PREFIX, "[ERROR]", ...args);
}
