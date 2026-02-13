import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";
import { log, error as logError } from "../../utils/log";

export class SerialService {
  private port: SerialPort | null = null;
  private parser: ReadlineParser | null = null;
  private lineCallbacks: Set<(line: string) => void> = new Set();

  async connect(portPath: string, baud: number): Promise<void> {
    if (this.port?.isOpen) await this.disconnect();

    this.port = new SerialPort({ path: portPath, baudRate: baud, autoOpen: false });
    this.parser = this.port.pipe(new ReadlineParser({ delimiter: "\r\n" }));

    this.parser.on("data", (line: string) => {
      for (const cb of this.lineCallbacks) cb(line);
    });

    return new Promise((resolve, reject) => {
      this.port!.open((err) => {
        if (err) { logError("Serial open failed:", err); reject(err); }
        else { log(`Serial connected: ${portPath} @ ${baud}`); resolve(); }
      });
    });
  }

  async disconnect(): Promise<void> {
    if (!this.port?.isOpen) return;
    return new Promise((resolve) => {
      this.port!.close(() => { this.port = null; this.parser = null; resolve(); });
    });
  }

  send(data: string): void {
    if (!this.port?.isOpen) return;
    this.port.write(data);
  }

  onLine(cb: (line: string) => void): () => void {
    this.lineCallbacks.add(cb);
    return () => { this.lineCallbacks.delete(cb); };
  }

  isConnected(): boolean { return !!this.port?.isOpen; }
}

export const serialService = new SerialService();
