export function formatResistance(ohms: number): string {
  if (ohms >= 1_000_000) return `${ohms / 1_000_000}M\u03A9`;
  if (ohms >= 1_000) return `${ohms / 1_000}k\u03A9`;
  return `${ohms}\u03A9`;
}

export function formatTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function formatCurrent(mA: number): string {
  if (mA < 1) return `${(mA * 1000).toFixed(0)}\u00B5A`;
  return `${mA.toFixed(1)}mA`;
}
