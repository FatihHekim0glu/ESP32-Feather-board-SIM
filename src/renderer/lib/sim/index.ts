// ── Simulation Engine - Top-level Exports ─────────────────────────────────
// Re-exports all public simulation engine modules for convenient importing.
// This is the single entry point for consuming the simulation engine.
//
// Usage:
//   import { Scheduler, buildCircuitGraph, evaluateLed } from "../lib/sim";
//   const scheduler = createSimulation(arduinoCode);
//   scheduler.start();

// ── VM layer ──────────────────────────────────────────────────────────────

export type {
  Program,
  TopLevelDeclaration,
  FunctionDeclaration,
  Parameter,
  Block,
  Statement,
  VariableDeclaration,
  DefineDirective,
  IncludeDirective,
  ExpressionStatement,
  IfStatement,
  ForStatement,
  WhileStatement,
  DoWhileStatement,
  SwitchStatement,
  SwitchCase,
  ReturnStatement,
  BreakStatement,
  ContinueStatement,
  Expression,
  AssignmentExpression,
  BinaryExpression,
  UnaryExpression,
  UpdateExpression,
  CallExpression,
  MemberCallExpression,
  ArrayAccessExpression,
  Identifier,
  NumericLiteral,
  StringLiteral,
  BooleanLiteral,
  ArrayInitializer,
  ConditionalExpression,
  CastExpression,
} from "./vm/ast";

export { preprocess } from "./vm/preprocessor";
export type { PreprocessResult } from "./vm/preprocessor";

export { ArduinoInterpreter, DelaySignal } from "./vm/interpreter";
export type { Value, HardwareCallbacks } from "./vm/interpreter";

export { isBuiltinFunction, callBuiltin } from "./vm/builtins";

// ── Runtime layer ─────────────────────────────────────────────────────────

export { SimTime } from "./runtime/time";
export { SimSerial } from "./runtime/serial";
export { PinManager } from "./runtime/pins";
export type { PinMode, PinInfo, PwmChannelConfig } from "./runtime/pins";

export { Scheduler } from "./runtime/scheduler";
export type { SchedulerState, SimulationError } from "./runtime/scheduler";

// ── Circuit analysis layer ────────────────────────────────────────────────

export { CircuitGraph, buildCircuitGraph } from "./circuit/graph";
export type { EdgeType, CircuitEdge } from "./circuit/graph";

export { evaluateLed, evaluateLedWithPwm } from "./circuit/ledModel";
export type { LedResult } from "./circuit/ledModel";

export { evaluateButtonInput } from "./circuit/buttonModel";

export { evaluateVoltageDivider } from "./circuit/dividerModel";
export type { VoltageDividerResult } from "./circuit/dividerModel";

// ── Convenience factory ───────────────────────────────────────────────────

/**
 * Creates a fully configured Scheduler instance ready for simulation.
 *
 * This is a convenience function that:
 * 1. Creates a new Scheduler
 * 2. Loads and preprocesses the provided Arduino source code
 *
 * Note: You must call `scheduler.setParser(parserFn)` before calling this,
 * or call `scheduler.loadAST(ast)` instead if you have a pre-parsed AST.
 *
 * After creation, call `scheduler.start()` to begin the simulation loop,
 * or `scheduler.step()` for single-step execution.
 *
 * @param code - Raw Arduino C++ source code
 * @returns A configured Scheduler instance (not yet running)
 *
 * @example
 * ```ts
 * import { createSimulation } from "../lib/sim";
 *
 * const scheduler = createSimulation(sketchCode);
 * scheduler.setOnStateChange(() => {
 *   // Update UI with new simulation state
 *   const pins = scheduler.getPins().getAllPins();
 *   const serial = scheduler.getSerial().getOutput();
 *   const time = scheduler.getTime().formatTime();
 * });
 * scheduler.start();
 * ```
 */
export function createSimulation(code: string): Scheduler {
  const scheduler = new Scheduler();

  // The parser must be provided before loading code.
  // The consumer of this function is responsible for calling setParser().
  // If no parser is set, load() will throw a descriptive error.

  try {
    scheduler.load(code);
  } catch (e) {
    // If load fails because no parser is set, re-throw with helpful message
    if (e instanceof Error && e.message.includes("No parser configured")) {
      throw new Error(
        "createSimulation requires a parser. " +
        "Call scheduler.setParser(parserFn) before loading code, " +
        "or use createSimulationWithParser() instead."
      );
    }
    throw e;
  }

  return scheduler;
}

/**
 * Creates a Scheduler with a parser function already configured.
 *
 * @param code - Raw Arduino C++ source code
 * @param parser - Function that parses preprocessed code into a Program AST
 * @returns A configured and loaded Scheduler instance (not yet running)
 */
export function createSimulationWithParser(
  code: string,
  parser: (code: string) => Program
): Scheduler {
  const scheduler = new Scheduler();
  scheduler.setParser(parser);
  scheduler.load(code);
  return scheduler;
}
