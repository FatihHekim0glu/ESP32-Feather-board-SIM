// ── AST Node Types for Arduino C++ Subset Parser ──────────────────────────
// Defines the complete Abstract Syntax Tree node hierarchy used by the
// preprocessor, parser, and interpreter to represent Arduino sketches.

// ── Program (root node) ───────────────────────────────────────────────────

export interface Program {
  type: "Program";
  body: TopLevelDeclaration[];
}

// ── Top-level declarations ────────────────────────────────────────────────

export type TopLevelDeclaration =
  | FunctionDeclaration
  | VariableDeclaration
  | DefineDirective
  | IncludeDirective;

export interface FunctionDeclaration {
  type: "FunctionDeclaration";
  returnType: string;
  name: string;
  params: Parameter[];
  body: Block;
}

export interface Parameter {
  type: "Parameter";
  varType: string;
  name: string;
}

export interface Block {
  type: "Block";
  statements: Statement[];
}

// ── Statements ────────────────────────────────────────────────────────────

export type Statement =
  | VariableDeclaration
  | ExpressionStatement
  | IfStatement
  | ForStatement
  | WhileStatement
  | DoWhileStatement
  | SwitchStatement
  | ReturnStatement
  | BreakStatement
  | ContinueStatement
  | Block;

export interface VariableDeclaration {
  type: "VariableDeclaration";
  varType: string;
  name: string;
  initializer: Expression | null;
  isConst: boolean;
  arraySize: number | null;
}

export interface DefineDirective {
  type: "DefineDirective";
  name: string;
  value: string;
}

export interface IncludeDirective {
  type: "IncludeDirective";
  path: string;
}

export interface ExpressionStatement {
  type: "ExpressionStatement";
  expression: Expression;
}

export interface IfStatement {
  type: "IfStatement";
  condition: Expression;
  consequent: Block;
  alternate: Block | IfStatement | null;
}

export interface ForStatement {
  type: "ForStatement";
  init: Statement | null;
  condition: Expression | null;
  update: Expression | null;
  body: Block;
}

export interface WhileStatement {
  type: "WhileStatement";
  condition: Expression;
  body: Block;
}

export interface DoWhileStatement {
  type: "DoWhileStatement";
  body: Block;
  condition: Expression;
}

export interface SwitchStatement {
  type: "SwitchStatement";
  discriminant: Expression;
  cases: SwitchCase[];
}

export interface SwitchCase {
  type: "SwitchCase";
  test: Expression | null; // null = default case
  consequent: Statement[];
}

export interface ReturnStatement {
  type: "ReturnStatement";
  value: Expression | null;
}

export interface BreakStatement {
  type: "BreakStatement";
}

export interface ContinueStatement {
  type: "ContinueStatement";
}

// ── Expressions ───────────────────────────────────────────────────────────

export type Expression =
  | AssignmentExpression
  | BinaryExpression
  | UnaryExpression
  | UpdateExpression
  | CallExpression
  | MemberCallExpression
  | ArrayAccessExpression
  | Identifier
  | NumericLiteral
  | StringLiteral
  | BooleanLiteral
  | ArrayInitializer
  | ConditionalExpression
  | CastExpression;

export interface AssignmentExpression {
  type: "AssignmentExpression";
  operator: string; // "=", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "<<=", ">>="
  left: Expression;
  right: Expression;
}

export interface BinaryExpression {
  type: "BinaryExpression";
  operator: string; // "+", "-", "*", "/", "%", "==", "!=", "<", ">", "<=", ">=", "&&", "||", "&", "|", "^", "<<", ">>"
  left: Expression;
  right: Expression;
}

export interface UnaryExpression {
  type: "UnaryExpression";
  operator: string; // "-", "!", "~"
  operand: Expression;
  prefix: boolean;
}

export interface UpdateExpression {
  type: "UpdateExpression";
  operator: "++" | "--";
  argument: Expression;
  prefix: boolean;
}

export interface CallExpression {
  type: "CallExpression";
  callee: string;
  arguments: Expression[];
}

export interface MemberCallExpression {
  type: "MemberCallExpression";
  object: string;
  method: string;
  arguments: Expression[];
}

export interface ArrayAccessExpression {
  type: "ArrayAccessExpression";
  array: string;
  index: Expression;
}

export interface Identifier {
  type: "Identifier";
  name: string;
}

export interface NumericLiteral {
  type: "NumericLiteral";
  value: number;
}

export interface StringLiteral {
  type: "StringLiteral";
  value: string;
}

export interface BooleanLiteral {
  type: "BooleanLiteral";
  value: boolean;
}

export interface ArrayInitializer {
  type: "ArrayInitializer";
  elements: Expression[];
}

export interface ConditionalExpression {
  type: "ConditionalExpression";
  test: Expression;
  consequent: Expression;
  alternate: Expression;
}

export interface CastExpression {
  type: "CastExpression";
  targetType: string;
  expression: Expression;
}
