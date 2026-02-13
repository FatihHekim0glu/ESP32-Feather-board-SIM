export type CircuitPilotApi = {
  aiGeneratePlan(req: {
    userPrompt: string;
    projectSnapshot: unknown;
  }): Promise<{ ok: true; plan: unknown } | { ok: false; error: string }>;

  listSerialPorts(): Promise<unknown[]>;

  connectSerial(
    portPath: string,
    baud: number
  ): Promise<{ ok: true } | { ok: false; error: string }>;

  disconnectSerial(): Promise<void>;

  onSerialLine(cb: (line: string) => void): () => void;

  ensureArduinoToolchain(): Promise<
    { ok: true } | { ok: false; error: string }
  >;

  compileAndUpload(req: { code: string; portPath: string }): Promise<
    { ok: true; log: string } | { ok: false; error: string; log: string }
  >;

  settingsGet(): Promise<unknown>;

  settingsSet(patch: unknown): Promise<void>;

  saveProjectDialog(
    state: unknown
  ): Promise<{ ok: true; path: string } | { ok: false; error: string }>;

  openProjectDialog(): Promise<
    { ok: true; state: unknown; path: string } | { ok: false; error: string }
  >;
};

declare global {
  interface Window {
    circuitpilot: CircuitPilotApi;
  }
}
