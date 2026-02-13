// ── Serial Output Ring Buffer ─────────────────────────────────────────────
// Simulates the Arduino Serial interface for output display.
// Maintains a ring buffer of output lines with a configurable maximum.
//
// The buffer stores individual lines. When a line exceeds maxLineLength,
// it is truncated. When the total number of lines exceeds maxLines,
// the oldest lines are dropped.

export class SimSerial {
  /** Circular buffer of output lines */
  private buffer: string[] = [];

  /** Maximum number of lines to keep in the buffer */
  private maxLines: number = 500;

  /** Maximum length of a single line (characters) */
  private maxLineLength: number = 1000;

  /** Current baud rate (0 = not initialized) */
  private baudRate: number = 0;

  /** Current incomplete line being built by print() calls */
  private currentLine: string = "";

  /** Listeners notified when new output is available */
  private listeners: Array<(line: string) => void> = [];

  /**
   * Initializes the serial interface with the given baud rate.
   * Equivalent to Serial.begin(baud).
   *
   * @param baud - Baud rate (e.g., 9600, 115200)
   */
  begin(baud: number): void {
    this.baudRate = baud;
    // Do not clear buffer on re-init to preserve previous output
  }

  /**
   * Returns the current baud rate. 0 means Serial has not been initialized.
   */
  getBaudRate(): number {
    return this.baudRate;
  }

  /**
   * Returns true if Serial has been initialized (begin() called).
   */
  isInitialized(): boolean {
    return this.baudRate > 0;
  }

  /**
   * Appends text to the current line without a newline.
   * Equivalent to Serial.print(val).
   *
   * @param val - Text to print
   */
  print(val: string): void {
    if (!this.isInitialized()) return;

    // Handle embedded newlines in the value
    const parts = val.split("\n");
    for (let i = 0; i < parts.length; i++) {
      this.currentLine += parts[i];

      // If there are more parts, flush the current line
      if (i < parts.length - 1) {
        this.flushLine();
      }
    }

    // Truncate current line if too long
    if (this.currentLine.length > this.maxLineLength) {
      this.currentLine = this.currentLine.slice(0, this.maxLineLength);
    }
  }

  /**
   * Appends text followed by a newline, completing the current line.
   * Equivalent to Serial.println(val).
   *
   * @param val - Text to print (followed by newline)
   */
  println(val: string): void {
    if (!this.isInitialized()) return;

    this.print(val);
    this.flushLine();
  }

  /**
   * Returns all output lines currently in the buffer.
   * The most recent line is last in the array.
   */
  getOutput(): string[] {
    // Include the current incomplete line if non-empty
    if (this.currentLine.length > 0) {
      return [...this.buffer, this.currentLine];
    }
    return [...this.buffer];
  }

  /**
   * Returns the last N lines from the buffer.
   *
   * @param n - Number of lines to return
   */
  getLastLines(n: number): string[] {
    const output = this.getOutput();
    return output.slice(Math.max(0, output.length - n));
  }

  /**
   * Returns the total number of complete lines in the buffer.
   */
  getLineCount(): number {
    return this.buffer.length;
  }

  /**
   * Clears all output and resets the serial state.
   */
  clear(): void {
    this.buffer = [];
    this.currentLine = "";
  }

  /**
   * Fully resets the serial interface (clears output and baud rate).
   */
  reset(): void {
    this.buffer = [];
    this.currentLine = "";
    this.baudRate = 0;
    this.listeners = [];
  }

  /**
   * Sets the maximum number of lines to keep in the buffer.
   *
   * @param max - Maximum line count (must be >= 1)
   */
  setMaxLines(max: number): void {
    this.maxLines = Math.max(1, max);
    this.trimBuffer();
  }

  /**
   * Registers a listener that is called whenever a complete line is added.
   *
   * @param listener - Callback receiving the new line
   * @returns Unsubscribe function
   */
  onLine(listener: (line: string) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const idx = this.listeners.indexOf(listener);
      if (idx >= 0) {
        this.listeners.splice(idx, 1);
      }
    };
  }

  // ── Private helpers ───────────────────────────────────────────────────

  /** Flushes the current incomplete line to the buffer */
  private flushLine(): void {
    const line = this.currentLine;
    this.buffer.push(line);
    this.currentLine = "";
    this.trimBuffer();

    // Notify listeners
    for (const listener of this.listeners) {
      try {
        listener(line);
      } catch {
        // Ignore listener errors
      }
    }
  }

  /** Trims the buffer to the maximum number of lines */
  private trimBuffer(): void {
    if (this.buffer.length > this.maxLines) {
      const excess = this.buffer.length - this.maxLines;
      this.buffer.splice(0, excess);
    }
  }
}
