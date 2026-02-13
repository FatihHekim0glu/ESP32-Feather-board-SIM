// ── Simulation Scheduler ──────────────────────────────────────────────────
// Orchestrates the Arduino simulation by coordinating:
//   - The AST interpreter (runs setup/loop)
//   - Virtual time management
//   - Serial output buffering
//   - GPIO pin state
//
// The scheduler uses requestAnimationFrame for the simulation loop,
// processing one or more loop() iterations per frame depending on
// delay state and time advancement.

import { ArduinoInterpreter, DelaySignal } from "../vm/interpreter";
import type { HardwareCallbacks } from "../vm/interpreter";
import type { Program } from "../vm/ast";
import { preprocess } from "../vm/preprocessor";
import { SimTime } from "./time";
import { SimSerial } from "./serial";
import { PinManager } from "./pins";

// ── Scheduler state enum ──────────────────────────────────────────────────

export type SchedulerState = "idle" | "running" | "paused" | "error";

// ── Error info ────────────────────────────────────────────────────────────

export interface SimulationError {
  message: string;
  phase: "preprocess" | "parse" | "setup" | "loop";
  timestamp: number;
}

// ── Scheduler Class ───────────────────────────────────────────────────────

export class Scheduler {
  private interpreter: ArduinoInterpreter | null = null;
  private time: SimTime;
  private serial: SimSerial;
  private pins: PinManager;
  private setupDone: boolean = false;
  private delayUntil: number = 0;
  private running: boolean = false;
  private animFrameId: number | null = null;
  private onStateChange: (() => void) | null = null;
  private state: SchedulerState = "idle";
  private lastError: SimulationError | null = null;
  private lastFrameTime: number = 0;
  private loopIterationsPerFrame: number = 1;
  private parseFn: ((code: string) => Program) | null = null;

  /** Maximum real-time per frame to prevent UI freezing (ms) */
  private static readonly MAX_FRAME_TIME = 12;

  /** Minimum simulated time advancement per frame (ms) */
  private static readonly MIN_TIME_PER_FRAME = 1;

  /** Default simulated time step when no delay is active (ms) */
  private static readonly DEFAULT_TICK_MS = 1;

  constructor() {
    this.time = new SimTime();
    this.serial = new SimSerial();
    this.pins = new PinManager();
  }

  // ── Parser injection ────────────────────────────────────────────────

  /**
   * Sets the parser function used to convert preprocessed code into an AST.
   * This allows the scheduler to remain decoupled from the parser implementation.
   *
   * @param fn - A function that takes preprocessed code and returns a Program AST
   */
  setParser(fn: (code: string) => Program): void {
    this.parseFn = fn;
  }

  // ── Loading ─────────────────────────────────────────────────────────

  /**
   * Loads Arduino source code: preprocesses, parses, and creates an interpreter.
   * Does NOT start execution - call start() or step() after loading.
   *
   * @param code - Raw Arduino C++ source code
   * @throws Error if parsing fails
   */
  load(code: string): void {
    this.stop();
    this.resetState();

    try {
      // Phase 1: Preprocess
      const preprocessed = preprocess(code);

      // Phase 2: Parse
      if (!this.parseFn) {
        throw new Error(
          "No parser configured. Call setParser() before load()."
        );
      }

      let ast: Program;
      try {
        ast = this.parseFn(preprocessed.code);
      } catch (e) {
        this.setError("parse", e instanceof Error ? e.message : String(e));
        throw e;
      }

      // Phase 3: Create interpreter with hardware callbacks
      const hw = this.createHardwareCallbacks();
      this.interpreter = new ArduinoInterpreter(ast, hw);
      this.state = "idle";
      this.lastError = null;
    } catch (e) {
      if (!this.lastError) {
        this.setError("preprocess", e instanceof Error ? e.message : String(e));
      }
      throw e;
    }
  }

  /**
   * Loads a pre-parsed AST directly (skips preprocessing and parsing).
   * Useful when the AST is constructed programmatically or already parsed.
   *
   * @param ast - A complete Program AST
   */
  loadAST(ast: Program): void {
    this.stop();
    this.resetState();

    const hw = this.createHardwareCallbacks();
    this.interpreter = new ArduinoInterpreter(ast, hw);
    this.state = "idle";
    this.lastError = null;
  }

  // ── Execution control ───────────────────────────────────────────────

  /**
   * Starts the simulation loop.
   * Runs setup() if not yet done, then continuously calls loop() via
   * requestAnimationFrame.
   */
  start(): void {
    if (!this.interpreter) {
      throw new Error("No code loaded. Call load() first.");
    }

    if (this.running) return;

    // Run setup on first start
    if (!this.setupDone) {
      try {
        this.interpreter.runSetup();
        this.setupDone = true;
      } catch (e) {
        if (e instanceof DelaySignal) {
          // delay() in setup - advance time and mark setup done
          this.time.advanceExact(e.ms);
          this.delayUntil = this.time.getRawMs();
          this.setupDone = true;
        } else {
          this.setError("setup", e instanceof Error ? e.message : String(e));
          this.notifyStateChange();
          return;
        }
      }
    }

    this.running = true;
    this.state = "running";
    this.lastFrameTime = performance.now();
    this.notifyStateChange();
    this.scheduleFrame();
  }

  /**
   * Pauses the simulation loop.
   * The simulation state is preserved and can be resumed with start().
   */
  stop(): void {
    this.running = false;
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.state === "running") {
      this.state = "paused";
    }
    this.notifyStateChange();
  }

  /**
   * Executes a single simulation step.
   * Advances 1ms of simulated time, or until the next delay expires.
   */
  step(): void {
    if (!this.interpreter) {
      throw new Error("No code loaded. Call load() first.");
    }

    // Run setup if needed
    if (!this.setupDone) {
      try {
        this.interpreter.runSetup();
        this.setupDone = true;
      } catch (e) {
        if (e instanceof DelaySignal) {
          this.time.advanceExact(e.ms);
          this.delayUntil = this.time.getRawMs();
          this.setupDone = true;
        } else {
          this.setError("setup", e instanceof Error ? e.message : String(e));
          this.notifyStateChange();
          return;
        }
      }
      this.notifyStateChange();
      return;
    }

    // Execute one loop iteration
    this.executeOneTick();
    this.notifyStateChange();
  }

  /**
   * Resets the simulation to initial state.
   * Clears all runtime state (time, serial, pins) and requires reload.
   */
  reset(): void {
    this.stop();
    this.resetState();
    this.notifyStateChange();
  }

  // ── State queries ───────────────────────────────────────────────────

  /** Returns true if the simulation loop is actively running */
  isRunning(): boolean {
    return this.running;
  }

  /** Returns the current scheduler state */
  getState(): SchedulerState {
    return this.state;
  }

  /** Returns the last error, if any */
  getError(): SimulationError | null {
    return this.lastError;
  }

  /** Returns the virtual time manager */
  getTime(): SimTime {
    return this.time;
  }

  /** Returns the serial output buffer */
  getSerial(): SimSerial {
    return this.serial;
  }

  /** Returns the GPIO pin state manager */
  getPins(): PinManager {
    return this.pins;
  }

  /** Returns true if setup() has been executed */
  isSetupDone(): boolean {
    return this.setupDone;
  }

  /**
   * Registers a callback that fires whenever simulation state changes.
   * Used by the UI to trigger re-renders.
   */
  setOnStateChange(cb: () => void): void {
    this.onStateChange = cb;
  }

  // ── Simulation loop ─────────────────────────────────────────────────

  private scheduleFrame(): void {
    if (!this.running) return;
    this.animFrameId = requestAnimationFrame((timestamp) => {
      this.onFrame(timestamp);
    });
  }

  /**
   * Main frame callback.
   * Executes as many loop() iterations as possible within the frame budget,
   * respecting delays and time advancement.
   */
  private onFrame(timestamp: number): void {
    if (!this.running || !this.interpreter) return;

    const realDelta = timestamp - this.lastFrameTime;
    this.lastFrameTime = timestamp;

    // Advance simulated time proportional to real elapsed time
    const simDelta = Math.max(
      Scheduler.MIN_TIME_PER_FRAME,
      realDelta * this.time.getSpeed()
    );
    this.time.advance(realDelta);

    const frameStart = performance.now();
    let iterationsThisFrame = 0;

    // Execute loop iterations until frame budget is exhausted
    while (performance.now() - frameStart < Scheduler.MAX_FRAME_TIME) {
      // Check if we're still in a delay period
      if (this.time.getRawMs() < this.delayUntil) {
        break; // Still waiting for delay to expire
      }

      // Execute one loop iteration
      const shouldBreak = this.executeOneTick();
      iterationsThisFrame++;

      if (shouldBreak) break;

      // Limit iterations per frame to prevent starvation
      if (iterationsThisFrame >= 100) break;
    }

    this.notifyStateChange();

    // Schedule next frame if still running
    if (this.running) {
      this.scheduleFrame();
    }
  }

  /**
   * Executes a single tick of the simulation.
   * Returns true if the frame loop should break (error or delay set).
   */
  private executeOneTick(): boolean {
    if (!this.interpreter) return true;

    // Skip if in delay
    if (this.time.getRawMs() < this.delayUntil) {
      return true;
    }

    try {
      const result = this.interpreter.runLoopOnce();
      if (result instanceof DelaySignal) {
        this.delayUntil = this.time.getRawMs() + result.ms;
        return true;
      }
      // No delay: advance by a default tick
      this.time.advanceExact(Scheduler.DEFAULT_TICK_MS);
    } catch (e) {
      if (e instanceof DelaySignal) {
        this.delayUntil = this.time.getRawMs() + e.ms;
        return true;
      }
      this.setError("loop", e instanceof Error ? e.message : String(e));
      this.running = false;
      this.state = "error";
      return true;
    }

    return false;
  }

  // ── Hardware callbacks ──────────────────────────────────────────────

  /**
   * Creates the HardwareCallbacks bridge that connects the interpreter
   * to the runtime subsystems (pins, serial, time).
   */
  private createHardwareCallbacks(): HardwareCallbacks {
    return {
      pinMode: (pin: number, mode: number) => {
        this.pins.setMode(pin, mode as 0 | 1 | 2);
      },
      digitalWrite: (pin: number, value: number) => {
        this.pins.write(pin, value);
      },
      digitalRead: (pin: number): number => {
        return this.pins.read(pin);
      },
      analogRead: (pin: number): number => {
        return this.pins.analogRead(pin);
      },
      analogWrite: (pin: number, value: number) => {
        this.pins.analogWrite(pin, value);
      },
      ledcSetup: (channel: number, freq: number, resolution: number) => {
        this.pins.ledcSetup(channel, freq, resolution);
      },
      ledcAttachPin: (pin: number, channel: number) => {
        this.pins.ledcAttachPin(pin, channel);
      },
      ledcWrite: (channel: number, duty: number) => {
        this.pins.ledcWrite(channel, duty);
      },
      delay: (ms: number) => {
        // This is called by the interpreter, but the actual delay is handled
        // by the DelaySignal thrown in the interpreter. This callback is a
        // hook for additional processing if needed.
      },
      millis: (): number => {
        return this.time.getMillis();
      },
      micros: (): number => {
        return this.time.getMicros();
      },
      serialBegin: (baud: number) => {
        this.serial.begin(baud);
      },
      serialPrint: (val: string) => {
        this.serial.print(val);
      },
      serialPrintln: (val: string) => {
        this.serial.println(val);
      },
    };
  }

  // ── Internal helpers ────────────────────────────────────────────────

  /** Resets all internal state without affecting loaded code */
  private resetState(): void {
    this.interpreter = null;
    this.setupDone = false;
    this.delayUntil = 0;
    this.running = false;
    this.state = "idle";
    this.lastError = null;
    this.time.reset();
    this.serial.reset();
    this.pins.reset();
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  /** Sets an error and updates state */
  private setError(phase: SimulationError["phase"], message: string): void {
    this.lastError = {
      message,
      phase,
      timestamp: this.time.getMillis(),
    };
    this.state = "error";
  }

  /** Notifies the state change callback */
  private notifyStateChange(): void {
    if (this.onStateChange) {
      try {
        this.onStateChange();
      } catch {
        // Ignore callback errors
      }
    }
  }
}
