import { compile } from "@jmespath-community/jmespath";

import { printExpressionAst } from "./printer";

export type FormatterDialect = "auto" | "standard" | "roarpath";

export interface FormatExpressionOptions {
  maxLineLength?: number;
  indentSize?: number;
  dialect?: FormatterDialect;
}

const DEFAULT_MAX_LINE_LENGTH = 100;
const DEFAULT_INDENT_SIZE = 2;
const DEFAULT_DIALECT: FormatterDialect = "auto";

export function formatExpression(expression: string, options: FormatExpressionOptions = {}): string {
  const maxLineLength = normalizeMaxLineLength(options.maxLineLength);
  const indentSize = normalizeIndentSize(options.indentSize);
  const dialect = normalizeDialect(options.dialect);

  const parsed = parseForDialect(expression, dialect);

  return printExpressionAst(parsed.ast, {
    maxLineLength,
    indentSize,
    rootSymbol: parsed.rootSymbol,
  });
}

function normalizeMaxLineLength(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 40) {
    return DEFAULT_MAX_LINE_LENGTH;
  }
  return Math.floor(value);
}

function normalizeIndentSize(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1 || value > 8) {
    return DEFAULT_INDENT_SIZE;
  }
  return Math.floor(value);
}

function normalizeDialect(value: FormatterDialect | undefined): FormatterDialect {
  if (value === "standard" || value === "roarpath" || value === "auto") {
    return value;
  }
  return DEFAULT_DIALECT;
}

function parseForDialect(
  expression: string,
  dialect: FormatterDialect,
): { ast: ReturnType<typeof compile>; rootSymbol: "$" | "~" } {
  if (dialect === "standard") {
    return {
      ast: compile(expression),
      rootSymbol: "$",
    };
  }

  if (dialect === "roarpath") {
    return parseRoarpath(expression);
  }

  try {
    return {
      ast: compile(expression),
      rootSymbol: "$",
    };
  } catch (standardError) {
    try {
      return parseRoarpath(expression);
    } catch (roarpathError) {
      const standardMessage = standardError instanceof Error ? standardError.message : String(standardError);
      const roarpathMessage = roarpathError instanceof Error ? roarpathError.message : String(roarpathError);
      throw new Error(
        `Could not parse expression as standard JMESPath (${standardMessage}) or RoarPath (${roarpathMessage}).`,
      );
    }
  }
}

function parseRoarpath(expression: string): { ast: ReturnType<typeof compile>; rootSymbol: "~" } {
  const normalized = rewriteRoarpathRootToDollar(expression);
  const ast = compile(normalized, { enable_legacy_literals: true });
  return {
    ast,
    rootSymbol: "~",
  };
}

function rewriteRoarpathRootToDollar(expression: string): string {
  const rewritten: string[] = [];
  let mode: "normal" | "doubleQuote" | "singleQuote" | "backtick" = "normal";

  for (let index = 0; index < expression.length; index += 1) {
    const char = expression[index];

    if (mode === "normal") {
      if (char === '"') {
        mode = "doubleQuote";
        rewritten.push(char);
        continue;
      }

      if (char === "'") {
        mode = "singleQuote";
        rewritten.push(char);
        continue;
      }

      if (char === "`") {
        mode = "backtick";
        rewritten.push(char);
        continue;
      }

      rewritten.push(char === "~" ? "$" : char);
      continue;
    }

    rewritten.push(char);
    if (char === "\\") {
      const next = expression[index + 1];
      if (next !== undefined) {
        rewritten.push(next);
        index += 1;
      }
      continue;
    }

    if (mode === "doubleQuote" && char === '"') {
      mode = "normal";
      continue;
    }

    if (mode === "singleQuote" && char === "'") {
      mode = "normal";
      continue;
    }

    if (mode === "backtick" && char === "`") {
      mode = "normal";
    }
  }

  return rewritten.join("");
}
