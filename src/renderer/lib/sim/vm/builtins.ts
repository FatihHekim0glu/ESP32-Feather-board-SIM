// ── Built-in Arduino Function Registry ────────────────────────────────────
// Maps Arduino built-in function names to their implementations.
// These functions are dispatched through HardwareCallbacks where they
// interact with hardware, or computed directly for pure functions.

import type { HardwareCallbacks, Value } from "./interpreter";

// ── Public API ────────────────────────────────────────────────────────────

/**
 * Returns true if the given function name is a built-in Arduino function.
 * The interpreter checks this before looking up user-defined functions.
 *
 * Note: "delay" is handled specially by the interpreter (throws DelaySignal),
 * so it is NOT listed here. Same for Serial methods (handled as member calls).
 */
export function isBuiltinFunction(name: string): boolean {
  return BUILTIN_REGISTRY.has(name);
}

/**
 * Calls a built-in function with the given arguments and hardware callbacks.
 * Returns the function's result value (or null for void functions).
 *
 * @param name - The function name
 * @param args - Evaluated argument values
 * @param hw - Hardware callback interface for I/O operations
 * @returns The function's return value
 * @throws Error if the function is not registered
 */
export function callBuiltin(name: string, args: Value[], hw: HardwareCallbacks): Value {
  const fn = BUILTIN_REGISTRY.get(name);
  if (!fn) {
    throw new Error(`Unknown built-in function: ${name}`);
  }
  return fn(args, hw);
}

// ── Type helpers ──────────────────────────────────────────────────────────

/** Convert a Value to a number, with null/undefined safety */
function toNum(val: Value): number {
  if (typeof val === "number") return val;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "string") return parseFloat(val) || 0;
  if (val === null) return 0;
  if (Array.isArray(val)) return val.length > 0 ? val[0] : 0;
  return 0;
}

/** Convert a Value to an integer (truncated) */
function toInt(val: Value): number {
  return Math.trunc(toNum(val));
}

/** Safely get argument as number, with default */
function argNum(args: Value[], index: number, defaultVal: number = 0): number {
  return index < args.length ? toNum(args[index]) : defaultVal;
}

/** Safely get argument as integer */
function argInt(args: Value[], index: number, defaultVal: number = 0): number {
  return index < args.length ? toInt(args[index]) : defaultVal;
}

// ── Built-in function type ────────────────────────────────────────────────

type BuiltinFn = (args: Value[], hw: HardwareCallbacks) => Value;

// ── Registry ──────────────────────────────────────────────────────────────

const BUILTIN_REGISTRY = new Map<string, BuiltinFn>();

function register(name: string, fn: BuiltinFn): void {
  BUILTIN_REGISTRY.set(name, fn);
}

// ── GPIO functions ────────────────────────────────────────────────────────

register("pinMode", (args, hw) => {
  hw.pinMode(argInt(args, 0), argInt(args, 1));
  return null;
});

register("digitalWrite", (args, hw) => {
  hw.digitalWrite(argInt(args, 0), argInt(args, 1));
  return null;
});

register("digitalRead", (args, hw) => {
  return hw.digitalRead(argInt(args, 0));
});

register("analogRead", (args, hw) => {
  return hw.analogRead(argInt(args, 0));
});

register("analogWrite", (args, hw) => {
  hw.analogWrite(argInt(args, 0), argInt(args, 1));
  return null;
});

// ── LEDC (ESP32 PWM) functions ────────────────────────────────────────────

register("ledcSetup", (args, hw) => {
  hw.ledcSetup(argInt(args, 0), argNum(args, 1), argInt(args, 2));
  return null;
});

register("ledcAttachPin", (args, hw) => {
  hw.ledcAttachPin(argInt(args, 0), argInt(args, 1));
  return null;
});

register("ledcWrite", (args, hw) => {
  hw.ledcWrite(argInt(args, 0), argInt(args, 1));
  return null;
});

register("ledcDetachPin", (_args, _hw) => {
  // Detach pin from LEDC channel - no-op in simulation
  return null;
});

// ── Timing functions ──────────────────────────────────────────────────────

register("millis", (_args, hw) => {
  return hw.millis();
});

register("micros", (_args, hw) => {
  return hw.micros();
});

// Note: delay() is handled specially in the interpreter (throws DelaySignal)
// and is NOT registered here. Same for delayMicroseconds().

// ── Math functions ────────────────────────────────────────────────────────

register("abs", (args) => {
  return Math.abs(argNum(args, 0));
});

register("min", (args) => {
  return Math.min(argNum(args, 0), argNum(args, 1));
});

register("max", (args) => {
  return Math.max(argNum(args, 0), argNum(args, 1));
});

register("constrain", (args) => {
  const x = argNum(args, 0);
  const low = argNum(args, 1);
  const high = argNum(args, 2);
  return Math.max(low, Math.min(x, high));
});

register("map", (args) => {
  const x = argNum(args, 0);
  const inMin = argNum(args, 1);
  const inMax = argNum(args, 2);
  const outMin = argNum(args, 3);
  const outMax = argNum(args, 4);
  // Arduino map uses integer math
  if (inMax === inMin) return outMin;
  return Math.trunc(((x - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin);
});

register("pow", (args) => {
  return Math.pow(argNum(args, 0), argNum(args, 1));
});

register("sqrt", (args) => {
  return Math.sqrt(argNum(args, 0));
});

register("sq", (args) => {
  const x = argNum(args, 0);
  return x * x;
});

register("sin", (args) => {
  return Math.sin(argNum(args, 0));
});

register("cos", (args) => {
  return Math.cos(argNum(args, 0));
});

register("tan", (args) => {
  return Math.tan(argNum(args, 0));
});

register("asin", (args) => {
  return Math.asin(argNum(args, 0));
});

register("acos", (args) => {
  return Math.acos(argNum(args, 0));
});

register("atan", (args) => {
  return Math.atan(argNum(args, 0));
});

register("atan2", (args) => {
  return Math.atan2(argNum(args, 0), argNum(args, 1));
});

register("log", (args) => {
  return Math.log(argNum(args, 0));
});

register("log10", (args) => {
  return Math.log10(argNum(args, 0));
});

register("exp", (args) => {
  return Math.exp(argNum(args, 0));
});

register("ceil", (args) => {
  return Math.ceil(argNum(args, 0));
});

register("floor", (args) => {
  return Math.floor(argNum(args, 0));
});

register("round", (args) => {
  return Math.round(argNum(args, 0));
});

// ── Random functions ──────────────────────────────────────────────────────

let randomSeed: number = Date.now();

/** Simple seeded PRNG (linear congruential generator) */
function nextRandom(): number {
  randomSeed = (randomSeed * 1103515245 + 12345) & 0x7fffffff;
  return randomSeed;
}

register("random", (args) => {
  if (args.length === 0) {
    return nextRandom();
  }
  if (args.length === 1) {
    const max = argInt(args, 0);
    if (max <= 0) return 0;
    return nextRandom() % max;
  }
  // random(min, max)
  const min = argInt(args, 0);
  const max = argInt(args, 1);
  if (max <= min) return min;
  return min + (nextRandom() % (max - min));
});

register("randomSeed", (args) => {
  randomSeed = argInt(args, 0);
  return null;
});

// ── Bit manipulation functions ────────────────────────────────────────────

register("bitRead", (args) => {
  const value = argInt(args, 0);
  const bit = argInt(args, 1);
  return (value >> bit) & 1;
});

register("bitWrite", (args) => {
  const value = argInt(args, 0);
  const bit = argInt(args, 1);
  const bitValue = argInt(args, 2);
  if (bitValue) {
    return value | (1 << bit);
  } else {
    return value & ~(1 << bit);
  }
});

register("bitSet", (args) => {
  const value = argInt(args, 0);
  const bit = argInt(args, 1);
  return value | (1 << bit);
});

register("bitClear", (args) => {
  const value = argInt(args, 0);
  const bit = argInt(args, 1);
  return value & ~(1 << bit);
});

register("bit", (args) => {
  const n = argInt(args, 0);
  return 1 << n;
});

register("lowByte", (args) => {
  return argInt(args, 0) & 0xff;
});

register("highByte", (args) => {
  return (argInt(args, 0) >> 8) & 0xff;
});

register("word", (args) => {
  if (args.length === 1) {
    return argInt(args, 0) & 0xffff;
  }
  // word(high, low)
  const high = argInt(args, 0) & 0xff;
  const low = argInt(args, 1) & 0xff;
  return (high << 8) | low;
});

// ── Type conversion functions ─────────────────────────────────────────────

register("byte", (args) => {
  return argInt(args, 0) & 0xff;
});

register("char", (args) => {
  return String.fromCharCode(argInt(args, 0));
});

register("int", (args) => {
  return toInt(args[0]);
});

register("long", (args) => {
  return toInt(args[0]);
});

register("float", (args) => {
  return toNum(args[0]);
});

// ── String utility functions ──────────────────────────────────────────────

register("String", (args) => {
  if (args.length === 0) return "";
  const val = args[0];
  if (typeof val === "number") {
    if (args.length >= 2) {
      const base = argInt(args, 1);
      switch (base) {
        case 2: return (val >>> 0).toString(2);
        case 8: return (val >>> 0).toString(8);
        case 16: return (val >>> 0).toString(16).toUpperCase();
        case 10:
        default:
          return Number.isInteger(val) ? String(val) : val.toFixed(argInt(args, 1));
      }
    }
    return Number.isInteger(val) ? String(val) : val.toFixed(2);
  }
  if (typeof val === "string") return val;
  if (val === null) return "";
  return String(val);
});

register("sizeof", (args) => {
  const val = args[0];
  if (Array.isArray(val)) return val.length;
  if (typeof val === "string") return val.length;
  return 1; // Primitive types are 1 "unit"
});

// ── Miscellaneous ─────────────────────────────────────────────────────────

register("tone", (_args, _hw) => {
  // No speaker simulation - no-op
  return null;
});

register("noTone", (_args, _hw) => {
  return null;
});

register("shiftOut", (_args, _hw) => {
  // Shift register output - no-op in sim
  return null;
});

register("shiftIn", (_args, _hw) => {
  return 0;
});

register("pulseIn", (_args, _hw) => {
  // Return a default pulse width (microseconds)
  return 0;
});

register("pulseInLong", (_args, _hw) => {
  return 0;
});

register("attachInterrupt", (_args, _hw) => {
  // Interrupts not simulated
  return null;
});

register("detachInterrupt", (_args, _hw) => {
  return null;
});

register("noInterrupts", (_args, _hw) => {
  return null;
});

register("interrupts", (_args, _hw) => {
  return null;
});

register("yield", (_args, _hw) => {
  return null;
});
