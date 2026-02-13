// ── Arduino C++ Subset Interpreter ────────────────────────────────────────
// Tree-walking AST interpreter for the Arduino C++ subset.
// This is the core of the CircuitPilot simulation engine.
//
// Features:
//   - Variable scoping: global, function-local, block-local
//   - All statement types: if/else, for, while, do-while, switch/case, return, break, continue
//   - All expression types: binary/unary ops, assignment, function calls, array access, casts
//   - Built-in Arduino function dispatch via HardwareCallbacks
//   - delay() throws a DelaySignal for cooperative scheduling
//   - Infinite loop protection (max steps per tick)
//   - Integer vs float arithmetic

import type {
  Program,
  Statement,
  Expression,
  Block,
  FunctionDeclaration,
  VariableDeclaration,
  ExpressionStatement,
  IfStatement,
  ForStatement,
  WhileStatement,
  DoWhileStatement,
  SwitchStatement,
  SwitchCase,
  ReturnStatement,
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
} from "./ast";

import { isBuiltinFunction, callBuiltin } from "./builtins";

// ── Value types ───────────────────────────────────────────────────────────

/** Runtime value type: numbers, strings, booleans, arrays, or null */
export type Value = number | string | boolean | number[] | null;

// ── Environment (variable scope) ──────────────────────────────────────────

interface VariableEntry {
  value: Value;
  type: string;
  isConst: boolean;
}

interface Environment {
  vars: Map<string, VariableEntry>;
  parent: Environment | null;
}

// ── Hardware callbacks interface ──────────────────────────────────────────

export interface HardwareCallbacks {
  pinMode(pin: number, mode: number): void;
  digitalWrite(pin: number, value: number): void;
  digitalRead(pin: number): number;
  analogRead(pin: number): number;
  analogWrite(pin: number, value: number): void;
  ledcSetup(channel: number, freq: number, resolution: number): void;
  ledcAttachPin(pin: number, channel: number): void;
  ledcWrite(channel: number, duty: number): void;
  delay(ms: number): void;
  millis(): number;
  micros(): number;
  serialBegin(baud: number): void;
  serialPrint(val: string): void;
  serialPrintln(val: string): void;
}

// ── Signal classes for control flow ───────────────────────────────────────

/**
 * Thrown when delay() is called, caught by the scheduler to pause execution.
 */
export class DelaySignal {
  public readonly ms: number;
  constructor(ms: number) {
    this.ms = ms;
  }
}

/**
 * Internal signal for returning values from functions.
 */
class ReturnSignal {
  public readonly value: Value;
  constructor(value: Value) {
    this.value = value;
  }
}

/**
 * Internal signal for breaking out of loops/switch.
 */
class BreakSignal {}

/**
 * Internal signal for continuing to next loop iteration.
 */
class ContinueSignal {}

// ── Main Interpreter Class ────────────────────────────────────────────────

export class ArduinoInterpreter {
  private ast: Program;
  private hw: HardwareCallbacks;
  private globalEnv: Environment;
  private functions: Map<string, FunctionDeclaration>;
  private stepCount: number = 0;
  private maxStepsPerTick: number;

  /** Arduino/ESP32 constants available in user code */
  private static readonly CONSTANTS: Record<string, number> = {
    HIGH: 1,
    LOW: 0,
    INPUT: 0,
    OUTPUT: 1,
    INPUT_PULLUP: 2,
    LED_BUILTIN: 13,
    A0: 26,
    A1: 25,
    A2: 34,
    A3: 39,
    A4: 36,
    A5: 4,
    RISING: 1,
    FALLING: 2,
    CHANGE: 3,
    LSBFIRST: 0,
    MSBFIRST: 1,
    PI: Math.PI,
    HALF_PI: Math.PI / 2,
    TWO_PI: Math.PI * 2,
    DEG_TO_RAD: Math.PI / 180,
    RAD_TO_DEG: 180 / Math.PI,
  };

  /** Integer types for arithmetic mode detection */
  private static readonly INT_TYPES = new Set([
    "int",
    "long",
    "short",
    "byte",
    "uint8_t",
    "int8_t",
    "uint16_t",
    "int16_t",
    "uint32_t",
    "int32_t",
    "unsigned",
    "unsigned int",
    "unsigned long",
    "unsigned short",
    "char",
    "unsigned char",
    "size_t",
    "boolean",
    "bool",
  ]);

  /** Float types for arithmetic mode detection */
  private static readonly FLOAT_TYPES = new Set([
    "float",
    "double",
  ]);

  constructor(ast: Program, hw: HardwareCallbacks, maxStepsPerTick: number = 10000) {
    this.ast = ast;
    this.hw = hw;
    this.maxStepsPerTick = maxStepsPerTick;
    this.functions = new Map();
    this.globalEnv = this.createEnvironment(null);

    // Initialize global environment with Arduino constants
    for (const [name, value] of Object.entries(ArduinoInterpreter.CONSTANTS)) {
      this.globalEnv.vars.set(name, {
        value,
        type: "int",
        isConst: true,
      });
    }

    // Register all user-defined functions
    this.registerFunctions();

    // Execute global variable declarations
    this.initializeGlobals();
  }

  // ── Environment management ────────────────────────────────────────────

  private createEnvironment(parent: Environment | null): Environment {
    return { vars: new Map(), parent };
  }

  private lookupVariable(name: string, env: Environment): VariableEntry {
    let current: Environment | null = env;
    while (current !== null) {
      if (current.vars.has(name)) {
        return current.vars.get(name)!;
      }
      current = current.parent;
    }
    throw new Error(`Undefined variable: ${name}`);
  }

  private setVariable(name: string, value: Value, env: Environment): void {
    let current: Environment | null = env;
    while (current !== null) {
      if (current.vars.has(name)) {
        const entry = current.vars.get(name)!;
        if (entry.isConst) {
          throw new Error(`Cannot assign to const variable: ${name}`);
        }
        entry.value = value;
        return;
      }
      current = current.parent;
    }
    throw new Error(`Undefined variable: ${name}`);
  }

  private declareVariable(
    name: string,
    value: Value,
    type: string,
    isConst: boolean,
    env: Environment
  ): void {
    if (env.vars.has(name)) {
      // Allow re-declaration in same scope (like C does for globals)
      env.vars.set(name, { value, type, isConst });
    } else {
      env.vars.set(name, { value, type, isConst });
    }
  }

  // ── Initialization ────────────────────────────────────────────────────

  /** Register all function declarations from the AST */
  private registerFunctions(): void {
    for (const decl of this.ast.body) {
      if (decl.type === "FunctionDeclaration") {
        this.functions.set(decl.name, decl);
      }
    }
  }

  /** Execute global variable declarations */
  private initializeGlobals(): void {
    for (const decl of this.ast.body) {
      if (decl.type === "VariableDeclaration") {
        this.executeVariableDeclaration(decl, this.globalEnv);
      }
    }
  }

  // ── Public API ────────────────────────────────────────────────────────

  /**
   * Execute the setup() function.
   * Called once at simulation start.
   */
  runSetup(): void {
    this.stepCount = 0;
    const setupFn = this.functions.get("setup");
    if (setupFn) {
      this.executeBlock(setupFn.body, this.createEnvironment(this.globalEnv));
    }
  }

  /**
   * Execute one iteration of the loop() function.
   * Returns a DelaySignal if delay() was called, otherwise null.
   */
  runLoopOnce(): DelaySignal | null {
    this.stepCount = 0;
    const loopFn = this.functions.get("loop");
    if (!loopFn) {
      return null;
    }
    try {
      this.executeBlock(loopFn.body, this.createEnvironment(this.globalEnv));
    } catch (e) {
      if (e instanceof DelaySignal) {
        return e;
      }
      throw e;
    }
    return null;
  }

  /**
   * Check whether setup() exists in the AST.
   */
  hasSetup(): boolean {
    return this.functions.has("setup");
  }

  /**
   * Check whether loop() exists in the AST.
   */
  hasLoop(): boolean {
    return this.functions.has("loop");
  }

  // ── Step counting (infinite loop protection) ──────────────────────────

  private countStep(): void {
    this.stepCount++;
    if (this.stepCount > this.maxStepsPerTick) {
      throw new Error(
        `Execution limit exceeded (${this.maxStepsPerTick} steps). ` +
        `Possible infinite loop in your sketch.`
      );
    }
  }

  // ── Block and statement execution ─────────────────────────────────────

  private executeBlock(
    block: Block,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    for (const stmt of block.statements) {
      const result = this.executeStatement(stmt, env);
      if (
        result instanceof ReturnSignal ||
        result instanceof BreakSignal ||
        result instanceof ContinueSignal
      ) {
        return result;
      }
    }
  }

  private executeStatement(
    stmt: Statement,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    this.countStep();

    switch (stmt.type) {
      case "VariableDeclaration":
        return this.executeVariableDeclaration(stmt, env);
      case "ExpressionStatement":
        this.evaluateExpression(stmt.expression, env);
        return;
      case "IfStatement":
        return this.executeIfStatement(stmt, env);
      case "ForStatement":
        return this.executeForStatement(stmt, env);
      case "WhileStatement":
        return this.executeWhileStatement(stmt, env);
      case "DoWhileStatement":
        return this.executeDoWhileStatement(stmt, env);
      case "SwitchStatement":
        return this.executeSwitchStatement(stmt, env);
      case "ReturnStatement":
        return this.executeReturnStatement(stmt, env);
      case "BreakStatement":
        return new BreakSignal();
      case "ContinueStatement":
        return new ContinueSignal();
      case "Block":
        return this.executeBlock(stmt, this.createEnvironment(env));
      default: {
        const _exhaustive: never = stmt;
        throw new Error(`Unknown statement type: ${(stmt as Statement).type}`);
      }
    }
  }

  // ── Variable declaration ──────────────────────────────────────────────

  private executeVariableDeclaration(
    decl: VariableDeclaration,
    env: Environment
  ): void {
    let value: Value = null;

    if (decl.arraySize !== null) {
      // Array declaration
      if (decl.initializer && decl.initializer.type === "ArrayInitializer") {
        value = decl.initializer.elements.map((e) =>
          this.toNumber(this.evaluateExpression(e, env))
        );
      } else {
        // Create zero-initialized array
        value = new Array(decl.arraySize).fill(0);
      }
    } else if (decl.initializer !== null) {
      value = this.evaluateExpression(decl.initializer, env);
    } else {
      // Default initialization based on type
      value = this.defaultValueForType(decl.varType);
    }

    this.declareVariable(decl.name, value, decl.varType, decl.isConst, env);
  }

  private defaultValueForType(type: string): Value {
    if (ArduinoInterpreter.FLOAT_TYPES.has(type)) return 0.0;
    if (type === "bool" || type === "boolean") return 0;
    if (type === "String" || type === "string") return "";
    return 0;
  }

  // ── If statement ──────────────────────────────────────────────────────

  private executeIfStatement(
    stmt: IfStatement,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    const condition = this.evaluateExpression(stmt.condition, env);
    if (this.isTruthy(condition)) {
      return this.executeBlock(stmt.consequent, this.createEnvironment(env));
    } else if (stmt.alternate) {
      if (stmt.alternate.type === "Block") {
        return this.executeBlock(stmt.alternate, this.createEnvironment(env));
      } else {
        // else if
        return this.executeIfStatement(stmt.alternate, env);
      }
    }
  }

  // ── For statement ─────────────────────────────────────────────────────

  private executeForStatement(
    stmt: ForStatement,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    const forEnv = this.createEnvironment(env);

    // Init
    if (stmt.init) {
      this.executeStatement(stmt.init, forEnv);
    }

    // Loop
    while (true) {
      this.countStep();

      // Condition
      if (stmt.condition) {
        const cond = this.evaluateExpression(stmt.condition, forEnv);
        if (!this.isTruthy(cond)) break;
      }

      // Body
      const result = this.executeBlock(stmt.body, this.createEnvironment(forEnv));
      if (result instanceof ReturnSignal) return result;
      if (result instanceof BreakSignal) break;
      // ContinueSignal falls through to update

      // Update
      if (stmt.update) {
        this.evaluateExpression(stmt.update, forEnv);
      }
    }
  }

  // ── While statement ───────────────────────────────────────────────────

  private executeWhileStatement(
    stmt: WhileStatement,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    while (true) {
      this.countStep();
      const cond = this.evaluateExpression(stmt.condition, env);
      if (!this.isTruthy(cond)) break;

      const result = this.executeBlock(stmt.body, this.createEnvironment(env));
      if (result instanceof ReturnSignal) return result;
      if (result instanceof BreakSignal) break;
      // ContinueSignal: re-evaluate condition
    }
  }

  // ── Do-while statement ────────────────────────────────────────────────

  private executeDoWhileStatement(
    stmt: DoWhileStatement,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    do {
      this.countStep();
      const result = this.executeBlock(stmt.body, this.createEnvironment(env));
      if (result instanceof ReturnSignal) return result;
      if (result instanceof BreakSignal) break;
      // ContinueSignal: re-evaluate condition

      const cond = this.evaluateExpression(stmt.condition, env);
      if (!this.isTruthy(cond)) break;
    } while (true);
  }

  // ── Switch statement ──────────────────────────────────────────────────

  private executeSwitchStatement(
    stmt: SwitchStatement,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    const discriminant = this.evaluateExpression(stmt.discriminant, env);
    let matched = false;
    let defaultCase: SwitchCase | null = null;

    // First pass: look for matching case
    for (const c of stmt.cases) {
      if (c.test === null) {
        defaultCase = c;
        continue;
      }

      const testValue = this.evaluateExpression(c.test, env);
      if (discriminant === testValue) {
        matched = true;
      }

      if (matched) {
        const result = this.executeSwitchCaseBody(c, env);
        if (result instanceof ReturnSignal) return result;
        if (result instanceof BreakSignal) return;
        // Fall through to next case
      }
    }

    // Default case (if no case matched or fall-through reached here)
    if (!matched && defaultCase) {
      const result = this.executeSwitchCaseBody(defaultCase, env);
      if (result instanceof ReturnSignal) return result;
      if (result instanceof BreakSignal) return;

      // Fall through to any cases after default
      let pastDefault = false;
      for (const c of stmt.cases) {
        if (c === defaultCase) {
          pastDefault = true;
          continue;
        }
        if (pastDefault) {
          const result2 = this.executeSwitchCaseBody(c, env);
          if (result2 instanceof ReturnSignal) return result2;
          if (result2 instanceof BreakSignal) return;
        }
      }
    }
  }

  private executeSwitchCaseBody(
    c: SwitchCase,
    env: Environment
  ): ReturnSignal | BreakSignal | ContinueSignal | void {
    for (const bodyStmt of c.consequent) {
      const result = this.executeStatement(bodyStmt, env);
      if (
        result instanceof ReturnSignal ||
        result instanceof BreakSignal ||
        result instanceof ContinueSignal
      ) {
        return result;
      }
    }
  }

  // ── Return statement ──────────────────────────────────────────────────

  private executeReturnStatement(
    stmt: ReturnStatement,
    env: Environment
  ): ReturnSignal {
    const value = stmt.value
      ? this.evaluateExpression(stmt.value, env)
      : null;
    return new ReturnSignal(value);
  }

  // ── Expression evaluation ─────────────────────────────────────────────

  private evaluateExpression(expr: Expression, env: Environment): Value {
    this.countStep();

    switch (expr.type) {
      case "NumericLiteral":
        return expr.value;
      case "StringLiteral":
        return expr.value;
      case "BooleanLiteral":
        return expr.value ? 1 : 0; // C-style: true=1, false=0
      case "Identifier":
        return this.evaluateIdentifier(expr, env);
      case "AssignmentExpression":
        return this.evaluateAssignment(expr, env);
      case "BinaryExpression":
        return this.evaluateBinary(expr, env);
      case "UnaryExpression":
        return this.evaluateUnary(expr, env);
      case "UpdateExpression":
        return this.evaluateUpdate(expr, env);
      case "CallExpression":
        return this.evaluateCall(expr, env);
      case "MemberCallExpression":
        return this.evaluateMemberCall(expr, env);
      case "ArrayAccessExpression":
        return this.evaluateArrayAccess(expr, env);
      case "ArrayInitializer":
        return this.evaluateArrayInitializer(expr, env);
      case "ConditionalExpression":
        return this.evaluateConditional(expr, env);
      case "CastExpression":
        return this.evaluateCast(expr, env);
      default: {
        const _exhaustive: never = expr;
        throw new Error(`Unknown expression type: ${(expr as Expression).type}`);
      }
    }
  }

  // ── Identifier ────────────────────────────────────────────────────────

  private evaluateIdentifier(expr: Identifier, env: Environment): Value {
    try {
      const entry = this.lookupVariable(expr.name, env);
      return entry.value;
    } catch {
      // Check Arduino constants as fallback
      if (expr.name in ArduinoInterpreter.CONSTANTS) {
        return ArduinoInterpreter.CONSTANTS[expr.name];
      }
      throw new Error(`Undefined variable: ${expr.name}`);
    }
  }

  // ── Assignment ────────────────────────────────────────────────────────

  private evaluateAssignment(expr: AssignmentExpression, env: Environment): Value {
    const rightVal = this.evaluateExpression(expr.right, env);

    // Handle array element assignment
    if (expr.left.type === "ArrayAccessExpression") {
      return this.assignArrayElement(expr.left, rightVal, expr.operator, env);
    }

    if (expr.left.type !== "Identifier") {
      throw new Error(`Invalid assignment target: ${expr.left.type}`);
    }

    const name = expr.left.name;
    let finalValue: Value;

    if (expr.operator === "=") {
      finalValue = rightVal;
    } else {
      const currentVal = this.lookupVariable(name, env).value;
      const left = this.toNumber(currentVal);
      const right = this.toNumber(rightVal);
      finalValue = this.applyCompoundAssignment(expr.operator, left, right);
    }

    this.setVariable(name, finalValue, env);
    return finalValue;
  }

  private assignArrayElement(
    access: ArrayAccessExpression,
    rightVal: Value,
    operator: string,
    env: Environment
  ): Value {
    const entry = this.lookupVariable(access.array, env);
    const arr = entry.value;
    if (!Array.isArray(arr)) {
      throw new Error(`${access.array} is not an array`);
    }
    const index = this.toNumber(this.evaluateExpression(access.index, env));
    if (index < 0 || index >= arr.length) {
      throw new Error(`Array index out of bounds: ${index} (array size: ${arr.length})`);
    }

    let finalValue: number;
    if (operator === "=") {
      finalValue = this.toNumber(rightVal);
    } else {
      finalValue = this.applyCompoundAssignment(operator, arr[index], this.toNumber(rightVal));
    }

    arr[index] = finalValue;
    return finalValue;
  }

  private applyCompoundAssignment(operator: string, left: number, right: number): number {
    switch (operator) {
      case "+=": return left + right;
      case "-=": return left - right;
      case "*=": return left * right;
      case "/=": return right !== 0 ? left / right : 0;
      case "%=": return right !== 0 ? left % right : 0;
      case "&=": return (left & right) | 0;
      case "|=": return (left | right) | 0;
      case "^=": return (left ^ right) | 0;
      case "<<=": return (left << right) | 0;
      case ">>=": return (left >> right) | 0;
      default:
        throw new Error(`Unknown assignment operator: ${operator}`);
    }
  }

  // ── Binary expression ─────────────────────────────────────────────────

  private evaluateBinary(expr: BinaryExpression, env: Environment): Value {
    // Short-circuit evaluation for logical operators
    if (expr.operator === "&&") {
      const left = this.evaluateExpression(expr.left, env);
      if (!this.isTruthy(left)) return 0;
      return this.isTruthy(this.evaluateExpression(expr.right, env)) ? 1 : 0;
    }
    if (expr.operator === "||") {
      const left = this.evaluateExpression(expr.left, env);
      if (this.isTruthy(left)) return 1;
      return this.isTruthy(this.evaluateExpression(expr.right, env)) ? 1 : 0;
    }

    const leftVal = this.evaluateExpression(expr.left, env);
    const rightVal = this.evaluateExpression(expr.right, env);

    // String concatenation with +
    if (expr.operator === "+" && (typeof leftVal === "string" || typeof rightVal === "string")) {
      return String(leftVal ?? "") + String(rightVal ?? "");
    }

    const left = this.toNumber(leftVal);
    const right = this.toNumber(rightVal);

    switch (expr.operator) {
      // Arithmetic
      case "+": return left + right;
      case "-": return left - right;
      case "*": return left * right;
      case "/":
        if (right === 0) return 0; // Arduino behavior: no exception
        // Integer division if both operands appear to be integers
        if (Number.isInteger(left) && Number.isInteger(right)) {
          return Math.trunc(left / right);
        }
        return left / right;
      case "%":
        if (right === 0) return 0;
        return left % right;

      // Comparison
      case "==": return left === right ? 1 : 0;
      case "!=": return left !== right ? 1 : 0;
      case "<": return left < right ? 1 : 0;
      case ">": return left > right ? 1 : 0;
      case "<=": return left <= right ? 1 : 0;
      case ">=": return left >= right ? 1 : 0;

      // Bitwise
      case "&": return (left & right) | 0;
      case "|": return (left | right) | 0;
      case "^": return (left ^ right) | 0;
      case "<<": return (left << right) | 0;
      case ">>": return (left >> right) | 0;

      default:
        throw new Error(`Unknown binary operator: ${expr.operator}`);
    }
  }

  // ── Unary expression ──────────────────────────────────────────────────

  private evaluateUnary(expr: UnaryExpression, env: Environment): Value {
    const operand = this.evaluateExpression(expr.operand, env);

    switch (expr.operator) {
      case "-": return -this.toNumber(operand);
      case "+": return +this.toNumber(operand);
      case "!": return this.isTruthy(operand) ? 0 : 1;
      case "~": return ~this.toNumber(operand) | 0;
      default:
        throw new Error(`Unknown unary operator: ${expr.operator}`);
    }
  }

  // ── Update expression (++, --) ────────────────────────────────────────

  private evaluateUpdate(expr: UpdateExpression, env: Environment): Value {
    if (expr.argument.type === "Identifier") {
      const name = expr.argument.name;
      const entry = this.lookupVariable(name, env);
      const oldVal = this.toNumber(entry.value);
      const newVal = expr.operator === "++" ? oldVal + 1 : oldVal - 1;

      this.setVariable(name, newVal, env);
      return expr.prefix ? newVal : oldVal;
    }

    if (expr.argument.type === "ArrayAccessExpression") {
      const access = expr.argument;
      const entry = this.lookupVariable(access.array, env);
      const arr = entry.value;
      if (!Array.isArray(arr)) {
        throw new Error(`${access.array} is not an array`);
      }
      const index = this.toNumber(this.evaluateExpression(access.index, env));
      const oldVal = arr[index];
      const newVal = expr.operator === "++" ? oldVal + 1 : oldVal - 1;
      arr[index] = newVal;
      return expr.prefix ? newVal : oldVal;
    }

    throw new Error(`Invalid update target: ${expr.argument.type}`);
  }

  // ── Function call ─────────────────────────────────────────────────────

  private evaluateCall(expr: CallExpression, env: Environment): Value {
    const args = expr.arguments.map((a) => this.evaluateExpression(a, env));

    // Check for built-in functions first
    if (isBuiltinFunction(expr.callee)) {
      return callBuiltin(expr.callee, args, this.hw);
    }

    // Special handling for delay - throw signal for scheduler
    if (expr.callee === "delay") {
      const ms = this.toNumber(args[0] ?? 0);
      this.hw.delay(ms);
      throw new DelaySignal(ms);
    }

    // Special handling for delayMicroseconds
    if (expr.callee === "delayMicroseconds") {
      const us = this.toNumber(args[0] ?? 0);
      const ms = us / 1000;
      if (ms >= 1) {
        this.hw.delay(ms);
        throw new DelaySignal(ms);
      }
      // Sub-millisecond delays: advance time but don't yield
      return null;
    }

    // Look up user-defined function
    const funcDecl = this.functions.get(expr.callee);
    if (!funcDecl) {
      throw new Error(`Undefined function: ${expr.callee}`);
    }

    return this.callUserFunction(funcDecl, args, env);
  }

  // ── Member call (object.method) ───────────────────────────────────────

  private evaluateMemberCall(expr: MemberCallExpression, env: Environment): Value {
    const args = expr.arguments.map((a) => this.evaluateExpression(a, env));

    // Serial object methods
    if (expr.object === "Serial") {
      return this.handleSerialMethod(expr.method, args);
    }

    // String methods
    const objValue = this.lookupVariable(expr.object, env).value;
    if (typeof objValue === "string") {
      return this.handleStringMethod(objValue, expr.object, expr.method, args, env);
    }

    throw new Error(`Unknown object method: ${expr.object}.${expr.method}`);
  }

  private handleSerialMethod(method: string, args: Value[]): Value {
    switch (method) {
      case "begin":
        this.hw.serialBegin(this.toNumber(args[0] ?? 9600));
        return null;
      case "print":
        this.hw.serialPrint(this.valueToString(args[0]));
        return null;
      case "println":
        this.hw.serialPrintln(this.valueToString(args[0] ?? ""));
        return null;
      case "write":
        this.hw.serialPrint(
          typeof args[0] === "number"
            ? String.fromCharCode(args[0])
            : this.valueToString(args[0])
        );
        return null;
      case "available":
        return 0; // No serial input in simulation
      case "read":
        return -1; // No data available
      case "parseInt":
        return 0;
      case "parseFloat":
        return 0.0;
      default:
        // Unknown Serial method - silently return null
        return null;
    }
  }

  private handleStringMethod(
    str: string,
    objName: string,
    method: string,
    args: Value[],
    env: Environment
  ): Value {
    switch (method) {
      case "length":
        return str.length;
      case "charAt":
        return str.charAt(this.toNumber(args[0] ?? 0));
      case "indexOf":
        return str.indexOf(this.valueToString(args[0]));
      case "substring":
        return str.substring(
          this.toNumber(args[0] ?? 0),
          args[1] != null ? this.toNumber(args[1]) : undefined
        );
      case "toUpperCase":
        return str.toUpperCase();
      case "toLowerCase":
        return str.toLowerCase();
      case "equals":
        return str === this.valueToString(args[0]) ? 1 : 0;
      case "concat": {
        const newStr = str + this.valueToString(args[0]);
        this.setVariable(objName, newStr, env);
        return newStr;
      }
      case "toInt":
        return parseInt(str, 10) || 0;
      case "toFloat":
        return parseFloat(str) || 0.0;
      case "trim":
        return str.trim();
      default:
        throw new Error(`Unknown String method: ${method}`);
    }
  }

  // ── User function call ────────────────────────────────────────────────

  private callUserFunction(
    funcDecl: FunctionDeclaration,
    args: Value[],
    _callerEnv: Environment
  ): Value {
    // Create a new environment parented by the global scope (lexical scoping)
    const funcEnv = this.createEnvironment(this.globalEnv);

    // Bind parameters
    for (let i = 0; i < funcDecl.params.length; i++) {
      const param = funcDecl.params[i];
      const value = i < args.length ? args[i] : this.defaultValueForType(param.varType);
      this.declareVariable(param.name, value, param.varType, false, funcEnv);
    }

    // Execute function body
    try {
      const result = this.executeBlock(funcDecl.body, funcEnv);
      if (result instanceof ReturnSignal) {
        return result.value;
      }
    } catch (e) {
      // Re-throw DelaySignal, BreakSignal, ContinueSignal
      throw e;
    }

    // void function returns null
    return null;
  }

  // ── Array access ──────────────────────────────────────────────────────

  private evaluateArrayAccess(expr: ArrayAccessExpression, env: Environment): Value {
    const entry = this.lookupVariable(expr.array, env);
    const arr = entry.value;
    if (!Array.isArray(arr)) {
      throw new Error(`${expr.array} is not an array`);
    }
    const index = this.toNumber(this.evaluateExpression(expr.index, env));
    if (index < 0 || index >= arr.length) {
      return 0; // Arduino silently returns 0 for out-of-bounds
    }
    return arr[index];
  }

  // ── Array initializer ─────────────────────────────────────────────────

  private evaluateArrayInitializer(expr: ArrayInitializer, env: Environment): Value {
    return expr.elements.map((e) => this.toNumber(this.evaluateExpression(e, env)));
  }

  // ── Conditional (ternary) expression ──────────────────────────────────

  private evaluateConditional(expr: ConditionalExpression, env: Environment): Value {
    const test = this.evaluateExpression(expr.test, env);
    if (this.isTruthy(test)) {
      return this.evaluateExpression(expr.consequent, env);
    } else {
      return this.evaluateExpression(expr.alternate, env);
    }
  }

  // ── Cast expression ───────────────────────────────────────────────────

  private evaluateCast(expr: CastExpression, env: Environment): Value {
    const value = this.evaluateExpression(expr.expression, env);

    if (ArduinoInterpreter.INT_TYPES.has(expr.targetType)) {
      const num = this.toNumber(value);
      // Apply integer truncation based on target type
      switch (expr.targetType) {
        case "byte":
        case "uint8_t":
        case "unsigned char":
          return (Math.trunc(num) & 0xff) >>> 0;
        case "int8_t":
        case "char": {
          let v = Math.trunc(num) & 0xff;
          if (v > 127) v -= 256;
          return v;
        }
        case "uint16_t":
        case "unsigned short":
          return (Math.trunc(num) & 0xffff) >>> 0;
        case "int16_t":
        case "short": {
          let v = Math.trunc(num) & 0xffff;
          if (v > 32767) v -= 65536;
          return v;
        }
        case "uint32_t":
        case "unsigned":
        case "unsigned int":
        case "unsigned long":
        case "size_t":
          return (Math.trunc(num) & 0xffffffff) >>> 0;
        case "bool":
        case "boolean":
          return num !== 0 ? 1 : 0;
        default:
          return Math.trunc(num) | 0;
      }
    }

    if (ArduinoInterpreter.FLOAT_TYPES.has(expr.targetType)) {
      return this.toNumber(value);
    }

    if (expr.targetType === "String") {
      return this.valueToString(value);
    }

    // Default: return as number
    return this.toNumber(value);
  }

  // ── Type conversion helpers ───────────────────────────────────────────

  private toNumber(val: Value): number {
    if (typeof val === "number") return val;
    if (typeof val === "boolean") return val ? 1 : 0;
    if (typeof val === "string") return parseFloat(val) || 0;
    if (val === null) return 0;
    if (Array.isArray(val)) return val.length > 0 ? val[0] : 0;
    return 0;
  }

  private isTruthy(val: Value): boolean {
    if (val === null) return false;
    if (typeof val === "number") return val !== 0;
    if (typeof val === "boolean") return val;
    if (typeof val === "string") return val.length > 0;
    if (Array.isArray(val)) return val.length > 0;
    return false;
  }

  private valueToString(val: Value): string {
    if (val === null) return "";
    if (typeof val === "number") {
      // Arduino-style formatting: integers print without decimals
      if (Number.isInteger(val)) return String(val);
      // Floats print with 2 decimal places by default
      return val.toFixed(2);
    }
    if (typeof val === "boolean") return val ? "1" : "0";
    if (typeof val === "string") return val;
    if (Array.isArray(val)) return val.join(",");
    return String(val);
  }
}
