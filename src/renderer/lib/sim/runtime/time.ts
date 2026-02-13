// ── Virtual Time Manager ──────────────────────────────────────────────────
// Manages simulated time for the Arduino simulation engine.
// Provides millis() and micros() equivalents with configurable speed.
//
// Time is tracked in milliseconds internally with microsecond precision
// via floating-point arithmetic. The speed multiplier allows the simulation
// to run faster or slower than real time.

export class SimTime {
  /** Current simulated time in milliseconds (floating point for micro precision) */
  private currentMs: number = 0;

  /** Speed multiplier: 1.0 = real-time, 2.0 = double speed, 0.5 = half speed */
  private speedMultiplier: number = 1;

  /** Minimum speed multiplier allowed */
  private static readonly MIN_SPEED = 0.01;

  /** Maximum speed multiplier allowed */
  private static readonly MAX_SPEED = 100;

  /**
   * Returns the current simulated time in milliseconds (truncated to integer).
   * Equivalent to Arduino's millis() function.
   */
  getMillis(): number {
    return Math.floor(this.currentMs);
  }

  /**
   * Returns the current simulated time in microseconds (truncated to integer).
   * Equivalent to Arduino's micros() function.
   * Note: wraps at 2^32 (~70 minutes) like real Arduino.
   */
  getMicros(): number {
    return Math.floor(this.currentMs * 1000) % 0x100000000;
  }

  /**
   * Advances the simulated time by the given number of milliseconds.
   * The actual advancement is scaled by the speed multiplier.
   *
   * @param deltaMs - Real-time milliseconds to advance (will be multiplied by speed)
   */
  advance(deltaMs: number): void {
    if (deltaMs < 0) return;
    this.currentMs += deltaMs * this.speedMultiplier;
  }

  /**
   * Advances the simulated time by an exact amount without speed scaling.
   * Used for delay() calls where the sketch specifies exact milliseconds.
   *
   * @param deltaMs - Simulated milliseconds to advance (not scaled by speed)
   */
  advanceExact(deltaMs: number): void {
    if (deltaMs < 0) return;
    this.currentMs += deltaMs;
  }

  /**
   * Resets the simulated time to zero and speed to 1x.
   */
  reset(): void {
    this.currentMs = 0;
    this.speedMultiplier = 1;
  }

  /**
   * Sets the simulation speed multiplier.
   * Clamped between MIN_SPEED and MAX_SPEED.
   *
   * @param multiplier - Speed multiplier (1.0 = real-time)
   */
  setSpeed(multiplier: number): void {
    this.speedMultiplier = Math.max(
      SimTime.MIN_SPEED,
      Math.min(multiplier, SimTime.MAX_SPEED)
    );
  }

  /**
   * Returns the current speed multiplier.
   */
  getSpeed(): number {
    return this.speedMultiplier;
  }

  /**
   * Returns the raw current time in milliseconds (full precision).
   * Useful for scheduling decisions.
   */
  getRawMs(): number {
    return this.currentMs;
  }

  /**
   * Sets the current time directly.
   * Used for restoring simulation state.
   *
   * @param ms - Time in milliseconds to set
   */
  setRawMs(ms: number): void {
    this.currentMs = Math.max(0, ms);
  }

  /**
   * Returns a human-readable timestamp string (HH:MM:SS.mmm).
   */
  formatTime(): string {
    const totalMs = Math.floor(this.currentMs);
    const ms = totalMs % 1000;
    const totalSec = Math.floor(totalMs / 1000);
    const sec = totalSec % 60;
    const totalMin = Math.floor(totalSec / 60);
    const min = totalMin % 60;
    const hr = Math.floor(totalMin / 60);

    const pad2 = (n: number) => String(n).padStart(2, "0");
    const pad3 = (n: number) => String(n).padStart(3, "0");
    return `${pad2(hr)}:${pad2(min)}:${pad2(sec)}.${pad3(ms)}`;
  }
}
