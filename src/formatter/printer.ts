import type { JSONValue } from "@jmespath-community/jmespath";

type ExpressionNode = {
  type: string;
  [key: string]: any;
};
type ComparatorType = "EQ" | "NE" | "GT" | "GTE" | "LT" | "LTE";
type BinaryExpressionNode<T extends string = string> = {
  type: T;
  left: ExpressionNode;
  right: ExpressionNode;
};
type FilterProjectionNode = BinaryExpressionNode<"FilterProjection"> & {
  condition: ExpressionNode;
};
type FunctionNode = {
  type: "Function";
  name: string;
  children: ExpressionNode[];
};
type MultiSelectHashNode = {
  type: "MultiSelectHash";
  children: Array<{ type: "KeyValuePair"; name: string; value: ExpressionNode }>;
};
type MultiSelectListNode = {
  type: "MultiSelectList";
  children: ExpressionNode[];
};
type TernaryNode = {
  type: "Ternary";
  condition: ExpressionNode;
  trueExpr: ExpressionNode;
  falseExpr: ExpressionNode;
};

export interface PrinterOptions {
  maxLineLength: number;
  indentSize: number;
  rootSymbol?: "$" | "~";
}

interface InlineOptions {
  suppressLeadingIdentity?: boolean;
}

type ParentSide =
  | "left"
  | "right"
  | "child"
  | "operand"
  | "condition"
  | "trueExpr"
  | "falseExpr"
  | "reference"
  | "expression"
  | "argument";

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;
const RESERVED_IDENTIFIERS = new Set(["let", "in"]);

const COMPARATOR_TEXT: Record<ComparatorType, string> = {
  EQ: "==",
  NE: "!=",
  GT: ">",
  GTE: ">=",
  LT: "<",
  LTE: "<=",
};

const ARITHMETIC_TEXT: Record<string, string> = {
  Plus: "+",
  Minus: "-",
  Star: "*",
  Divide: "/",
  Div: "//",
  Modulo: "%",
};

export function printExpressionAst(ast: ExpressionNode, options: PrinterOptions): string {
  const printer = new Printer(options.maxLineLength, options.indentSize, options.rootSymbol ?? "$");
  return printer.print(ast);
}

class Printer {
  constructor(
    private readonly maxLineLength: number,
    private readonly indentSize: number,
    private readonly rootSymbol: "$" | "~",
  ) {}

  print(node: ExpressionNode): string {
    return this.printAuto(node, 0, null, "left", {}).trim();
  }

  private printAuto(
    node: ExpressionNode,
    currentColumn: number,
    parent: ExpressionNode | null,
    side: ParentSide,
    options: InlineOptions,
  ): string {
    const inline = this.printInline(node, parent, side, options);
    if (!inline.includes("\n") && inline.length + currentColumn <= this.maxLineLength) {
      return inline;
    }

    const brokenBody = this.printBrokenBody(node, currentColumn, options);
    if (brokenBody === null) {
      return inline;
    }

    return this.wrapIfNeeded(node, parent, side, brokenBody);
  }

  private printInline(
    node: ExpressionNode,
    parent: ExpressionNode | null,
    side: ParentSide,
    options: InlineOptions,
  ): string {
    const body = this.printInlineBody(node, options);
    return this.wrapIfNeeded(node, parent, side, body);
  }

  private printInlineBody(node: ExpressionNode, options: InlineOptions): string {
    switch (node.type) {
      case "Field":
        return formatIdentifier(node.name);

      case "Literal":
        return formatLiteral(node.value);

      case "Index":
        return String(node.value);

      case "Slice":
        return formatSlice(node.start, node.stop, node.step);

      case "Identity":
        return options.suppressLeadingIdentity ? "" : "@";

      case "Current":
        return "@";

      case "Root":
        return this.rootSymbol;

      case "Variable":
        return `$${node.name}`;

      case "Binding": {
        const reference = this.printInline(node.reference, node, "reference", {});
        return `$${node.variable} = ${reference}`;
      }

      case "ExpressionReference": {
        const child = this.printInline(node.child, node, "child", {});
        return `&${child}`;
      }

      case "NotExpression": {
        const child = this.printInline(node.child, node, "child", {});
        return `!${child}`;
      }

      case "Unary": {
        const operator = node.operator === "Minus" ? "-" : "+";
        const operand = this.printInline(node.operand, node, "operand", {});
        return `${operator}${operand}`;
      }

      case "Arithmetic": {
        const operator = ARITHMETIC_TEXT[node.operator] ?? node.operator;
        const left = this.printInline(node.left, node, "left", {});
        const right = this.printInline(node.right, node, "right", {});
        return `${left} ${operator} ${right}`;
      }

      case "Comparator": {
        const operator = COMPARATOR_TEXT[node.name as ComparatorType];
        const left = this.printInline(node.left, node, "left", {});
        const right = this.printInline(node.right, node, "right", {});
        return `${left} ${operator} ${right}`;
      }

      case "AndExpression": {
        const left = this.printInline(node.left, node, "left", {});
        const right = this.printInline(node.right, node, "right", {});
        return `${left} && ${right}`;
      }

      case "OrExpression": {
        const left = this.printInline(node.left, node, "left", {});
        const right = this.printInline(node.right, node, "right", {});
        return `${left} || ${right}`;
      }

      case "Pipe": {
        const left = this.printInline(node.left, node, "left", {});
        const right = this.printInline(node.right, node, "right", {});
        return `${left} | ${right}`;
      }

      case "Ternary": {
        const condition = this.printInline(node.condition, node, "condition", {});
        const trueExpr = this.printInline(node.trueExpr, node, "trueExpr", {});
        const falseExpr = this.printInline(node.falseExpr, node, "falseExpr", {});
        return `${condition} ? ${trueExpr} : ${falseExpr}`;
      }

      case "LetExpression": {
        const bindings = node.bindings.map((binding: any) => this.printInline(binding, node, "reference", {}));
        const expression = this.printInline(node.expression, node, "expression", {});
        return `let ${bindings.join(", ")} in ${expression}`;
      }

      case "Function": {
        const args = node.children.map((child: any) => this.printInline(child, node, "argument", {}));
        return `${node.name}(${args.join(", ")})`;
      }

      case "Subexpression": {
        const left = this.printInline(node.left, node, "left", options);
        const right = this.printInline(node.right, node, "right", {});
        if (left.length === 0) {
          return right;
        }
        return `${left}.${right}`;
      }

      case "IndexExpression": {
        const left = this.printInline(node.left, node, "left", options);
        const right = this.printInline(node.right, node, "right", {});
        if (left.length === 0) {
          return `[${right}]`;
        }
        return `${left}[${right}]`;
      }

      case "Flatten": {
        const child = this.printInline(node.child, node, "child", options);
        if (child.length === 0) {
          return "[]";
        }
        return `${child}[]`;
      }

      case "Projection":
        return this.renderProjectionInline(node, options);

      case "FilterProjection":
        return this.renderFilterProjectionInline(node, options);

      case "ValueProjection":
        return this.renderValueProjectionInline(node, options);

      case "MultiSelectList":
        return this.renderMultiSelectListInline(node);

      case "MultiSelectHash":
        return this.renderMultiSelectHashInline(node);

    }
    throw new Error(`Unsupported AST node type: ${String(node.type)}`);
  }

  private renderProjectionInline(node: any, options: InlineOptions): string {
    let base: string;
    if (node.left.type === "Flatten") {
      const left = this.printInline(node.left.child, node, "left", options);
      base = left.length === 0 ? "[]" : `${left}[]`;
    } else if (isSliceProjection(node.left)) {
      base = this.printInline(node.left, node, "left", options);
    } else if (node.left.type === "Identity") {
      base = "[*]";
    } else {
      const left = this.printInline(node.left, node, "left", options);
      base = `${left}[*]`;
    }

    const right = this.printInline(node.right, node, "right", { suppressLeadingIdentity: true });
    if (right.length === 0) {
      return base;
    }
    return appendRelative(base, right, node.right);
  }

  private renderFilterProjectionInline(node: any, options: InlineOptions): string {
    const left = this.printInline(node.left, node, "left", options);
    const condition = this.printInline(node.condition, node, "condition", {});
    const base = `${left}[?${condition}]`;
    const right = this.printInline(node.right, node, "right", { suppressLeadingIdentity: true });
    if (right.length === 0) {
      return base;
    }
    return appendRelative(base, right, node.right);
  }

  private renderValueProjectionInline(node: any, options: InlineOptions): string {
    const left = this.printInline(node.left, node, "left", options);
    const base = left.length === 0 ? "*" : `${left}.*`;
    const right = this.printInline(node.right, node, "right", { suppressLeadingIdentity: true });
    if (right.length === 0) {
      return base;
    }
    return appendRelative(base, right, node.right);
  }

  private renderMultiSelectListInline(node: any): string {
    const children = node.children.map((child: any) => this.printInline(child, node, "argument", {}));
    return `[${children.join(", ")}]`;
  }

  private renderMultiSelectHashInline(node: any): string {
    const children = node.children.map((entry: any) => {
      const value = this.printInline(entry.value, entry, "reference", {});
      return `${formatObjectKey(entry.name)}: ${value}`;
    });
    return `{${children.join(", ")}}`;
  }

  private printBrokenBody(node: any, currentColumn: number, options: InlineOptions): string | null {
    switch (node.type) {
      case "Pipe":
        return this.printBrokenBinary(node, " | ", currentColumn);

      case "AndExpression":
        return this.printBrokenBinary(node, " && ", currentColumn);

      case "OrExpression":
        return this.printBrokenBinary(node, " || ", currentColumn);

      case "Arithmetic": {
        const operator = ARITHMETIC_TEXT[node.operator] ?? node.operator;
        return this.printBrokenBinary(node, ` ${operator} `, currentColumn);
      }

      case "Comparator": {
        const operator = COMPARATOR_TEXT[node.name as ComparatorType];
        return this.printBrokenBinary(node, ` ${operator} `, currentColumn);
      }

      case "Ternary":
        return this.printBrokenTernary(node, currentColumn);

      case "Function":
        return this.printBrokenFunction(node, currentColumn);

      case "MultiSelectList":
        return this.printBrokenList(node, currentColumn);

      case "MultiSelectHash":
        return this.printBrokenHash(node, currentColumn);

      case "LetExpression":
        return this.printBrokenLet(node, currentColumn);

      default:
        return null;
    }
  }

  private printBrokenBinary(node: any, operator: string, currentColumn: number): string {
    const left = this.printAuto(node.left, currentColumn, node, "left", {});
    const prefix = `${this.indent(this.indentSize)}${operator.trim()} `;
    const rightColumn = currentColumn + prefix.length;
    const right = this.printAuto(node.right, rightColumn, node, "right", {});
    return `${left}\n${prefixFirstLine(right, prefix)}`;
  }

  private printBrokenTernary(node: any, currentColumn: number): string {
    const condition = this.printAuto(node.condition, currentColumn, node, "condition", {});

    const truePrefix = `${this.indent(this.indentSize)}? `;
    const trueExpr = this.printAuto(
      node.trueExpr,
      currentColumn + truePrefix.length,
      node,
      "trueExpr",
      {},
    );

    const falsePrefix = `${this.indent(this.indentSize)}: `;
    const falseExpr = this.printAuto(
      node.falseExpr,
      currentColumn + falsePrefix.length,
      node,
      "falseExpr",
      {},
    );

    return `${condition}\n${prefixFirstLine(trueExpr, truePrefix)}\n${prefixFirstLine(falseExpr, falsePrefix)}`;
  }

  private printBrokenFunction(node: any, currentColumn: number): string {
    if (node.children.length === 0) {
      return `${node.name}()`;
    }

    const entries = node.children.map((child: any, index: number) => {
      const childColumn = currentColumn + this.indentSize;
      const rendered = this.printAuto(child, childColumn, node, "argument", {});
      const indented = this.indentEveryLine(rendered, this.indentSize);
      if (index < node.children.length - 1) {
        return appendSuffixToLastLine(indented, ",");
      }
      return indented;
    });

    return `${node.name}(\n${entries.join("\n")}\n)`;
  }

  private printBrokenList(node: any, currentColumn: number): string {
    if (node.children.length === 0) {
      return "[]";
    }

    const entries = node.children.map((child: any, index: number) => {
      const childColumn = currentColumn + this.indentSize;
      const rendered = this.printAuto(child, childColumn, node, "argument", {});
      const indented = this.indentEveryLine(rendered, this.indentSize);
      if (index < node.children.length - 1) {
        return appendSuffixToLastLine(indented, ",");
      }
      return indented;
    });

    return `[\n${entries.join("\n")}\n]`;
  }

  private printBrokenHash(node: any, currentColumn: number): string {
    if (node.children.length === 0) {
      return "{}";
    }

    const entries = node.children.map((entry: any, index: number) => {
      const prefix = `${this.indent(this.indentSize)}${formatObjectKey(entry.name)}: `;
      const valueColumn = currentColumn + prefix.length;
      const value = this.printAuto(entry.value, valueColumn, entry, "reference", {});
      const prefixed = prefixFirstLine(value, prefix);
      if (index < node.children.length - 1) {
        return appendSuffixToLastLine(prefixed, ",");
      }
      return prefixed;
    });

    return `{\n${entries.join("\n")}\n}`;
  }

  private printBrokenLet(node: any, currentColumn: number): string {
    const bindings = node.bindings.map((binding: any, index: number) => {
      const prefix = `${this.indent(this.indentSize)}$${binding.variable} = `;
      const reference = this.printAuto(
        binding.reference,
        currentColumn + prefix.length,
        binding,
        "reference",
        {},
      );
      const rendered = prefixFirstLine(reference, prefix);
      if (index < node.bindings.length - 1) {
        return appendSuffixToLastLine(rendered, ",");
      }
      return rendered;
    });

    const inPrefix = `${this.indent(this.indentSize)}in `;
    const expression = this.printAuto(
      node.expression,
      currentColumn + inPrefix.length,
      node,
      "expression",
      {},
    );
    const inLine = prefixFirstLine(expression, inPrefix);

    return `let\n${bindings.join("\n")}\n${inLine}`;
  }

  private wrapIfNeeded(
    node: ExpressionNode,
    parent: ExpressionNode | null,
    side: ParentSide,
    text: string,
  ): string {
    if (side === "argument" || side === "reference" || side === "expression") {
      return text;
    }

    if (side === "condition" && parent?.type === "FilterProjection") {
      return text;
    }

    if (!parent || !needsParentheses(node, parent, side)) {
      return text;
    }

    if (!text.includes("\n")) {
      return `(${text})`;
    }

    return `(\n${this.indentEveryLine(text, this.indentSize)}\n)`;
  }

  private indent(spaces: number): string {
    return " ".repeat(spaces);
  }

  private indentEveryLine(text: string, spaces: number): string {
    const prefix = this.indent(spaces);
    return text
      .split("\n")
      .map((line) => `${prefix}${line}`)
      .join("\n");
  }
}

function needsParentheses(node: ExpressionNode, parent: ExpressionNode, side: ParentSide): boolean {
  const nodePrecedence = precedence(node);
  const parentPrecedence = precedence(parent);

  if (nodePrecedence < parentPrecedence) {
    return true;
  }

  if (nodePrecedence > parentPrecedence) {
    return false;
  }

  switch (parent.type) {
    case "Arithmetic":
      return side === "right" && node.type === "Arithmetic";

    case "Pipe":
    case "AndExpression":
    case "OrExpression":
      return side === "right" && node.type === parent.type;

    case "Comparator":
      return node.type === "Comparator";

    case "Unary":
    case "NotExpression":
    case "ExpressionReference":
      return true;

    case "Ternary":
      if (side === "falseExpr") {
        return false;
      }
      return node.type === "Ternary";

    default:
      return false;
  }
}

function precedence(node: ExpressionNode): number {
  switch (node.type) {
    case "LetExpression":
      return 5;

    case "Pipe":
      return 10;

    case "Ternary":
      return 20;

    case "OrExpression":
      return 30;

    case "AndExpression":
      return 40;

    case "Comparator":
      return 50;

    case "Arithmetic":
      if (node.operator === "Plus" || node.operator === "Minus") {
        return 60;
      }
      return 70;

    case "Unary":
    case "NotExpression":
    case "ExpressionReference":
      return 80;

    case "Subexpression":
    case "IndexExpression":
    case "Projection":
    case "FilterProjection":
    case "ValueProjection":
    case "Flatten":
      return 90;

    default:
      return 100;
  }
}

function formatIdentifier(name: string): string {
  if (IDENTIFIER_PATTERN.test(name) && !RESERVED_IDENTIFIERS.has(name)) {
    return name;
  }

  return JSON.stringify(name);
}

function formatObjectKey(name: string): string {
  return formatIdentifier(name);
}

function formatLiteral(value: JSONValue): string {
  const json = JSON.stringify(value);
  if (json === undefined) {
    return "`null`";
  }

  return `\`${json.replaceAll("`", "\\`")}\``;
}

function formatSlice(start: number | null, stop: number | null, step: number | null): string {
  const startPart = start ?? "";
  const stopPart = stop ?? "";

  if (step === null) {
    return `${startPart}:${stopPart}`;
  }

  return `${startPart}:${stopPart}:${step}`;
}

function appendRelative(base: string, relative: string, rightNode: ExpressionNode): string {
  if (shouldOmitDot(relative, rightNode)) {
    return `${base}${relative}`;
  }
  return `${base}.${relative}`;
}

function shouldOmitDot(relative: string, rightNode: ExpressionNode): boolean {
  if (!relative.startsWith("[")) {
    return false;
  }

  if (rightNode.type === "MultiSelectList") {
    return false;
  }

  return true;
}

function isSliceProjection(node: ExpressionNode): boolean {
  return node.type === "IndexExpression" && node.right.type === "Slice";
}

function prefixFirstLine(text: string, prefix: string): string {
  const lines = text.split("\n");
  if (lines.length === 1) {
    return `${prefix}${lines[0]}`;
  }

  const continuation = " ".repeat(prefix.length);
  return [prefix + lines[0], ...lines.slice(1).map((line) => `${continuation}${line}`)].join("\n");
}

function appendSuffixToLastLine(text: string, suffix: string): string {
  const lines = text.split("\n");
  lines[lines.length - 1] = `${lines[lines.length - 1]}${suffix}`;
  return lines.join("\n");
}
