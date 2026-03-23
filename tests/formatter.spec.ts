import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { formatExpression } from "../src/formatter/formatExpression";

interface FixtureCase {
  name: string;
  input: string;
  expected: string;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FIXTURE_DIR = path.join(__dirname, "fixtures");
const FIXTURES = loadFixtures(FIXTURE_DIR);

describe("formatExpression fixtures", () => {
  for (const fixture of FIXTURES) {
    it(fixture.name, () => {
      const formatted = formatExpression(fixture.input, { maxLineLength: 100 });
      expect(formatted).toBe(fixture.expected);
    });
  }
});

describe("formatExpression behavior", () => {
  it("is idempotent for golden fixture output", () => {
    for (const fixture of FIXTURES) {
      const first = formatExpression(fixture.expected, { maxLineLength: 100 });
      const second = formatExpression(first, { maxLineLength: 100 });
      expect(second).toBe(first);
    }
  });

  it("wraps a long expression below configured width", () => {
    const input =
      "my_func(foo.bar.baz.qux.quux.corge.grault, another.path.with.many.segments, third.path.with.even.more.segments)";

    const formatted = formatExpression(input, { maxLineLength: 60 });
    expect(formatted).toContain("\n");
    expect(formatted).toBe(
      [
        "my_func(",
        "  foo.bar.baz.qux.quux.corge.grault,",
        "  another.path.with.many.segments,",
        "  third.path.with.even.more.segments",
        ")",
      ].join("\n"),
    );
  });

  it("throws for invalid input", () => {
    expect(() => formatExpression("foo[")).toThrow();
  });

  it("rejects RoarPath root syntax in standard mode", () => {
    expect(() => formatExpression("foo[?@ == ~.bar]", { dialect: "standard" })).toThrow();
  });

  it("formats RoarPath root syntax in roarpath mode", () => {
    const formatted = formatExpression("foo[?@ == ~.bar]", {
      dialect: "roarpath",
      maxLineLength: 100,
    });
    expect(formatted).toBe("foo[?@ == ~.bar]");
  });

  it("auto mode falls back to RoarPath parsing for ~ root syntax", () => {
    const formatted = formatExpression("foo[?@ == ~.bar]", {
      dialect: "auto",
      maxLineLength: 100,
    });
    expect(formatted).toBe("foo[?@ == ~.bar]");
  });

  it("auto mode keeps standard root output for standard expressions", () => {
    const formatted = formatExpression("foo[?@==$.bar]", {
      dialect: "auto",
      maxLineLength: 100,
    });
    expect(formatted).toBe("foo[?@ == $.bar]");
  });

  it("normalizes RoarPath legacy backtick literals canonically", () => {
    const one = formatExpression("sysinfo[].slice_string(name, `1,3`)", {
      dialect: "roarpath",
      maxLineLength: 100,
    });
    expect(one).toBe("sysinfo[].slice_string(name, `\"1,3\"`)");

    const two = formatExpression("Devices[?version_compare(version, `>`, ` 10.1.1`)].Name", {
      dialect: "roarpath",
      maxLineLength: 100,
    });
    expect(two).toBe("Devices[?version_compare(version, `\">\"`, `\"10.1.1\"`)].Name");
  });

  it("does not rewrite ~ inside quoted identifiers and literals", () => {
    const identifier = formatExpression("foo.\"a~b\"", { dialect: "roarpath", maxLineLength: 100 });
    expect(identifier).toBe("foo.\"a~b\"");

    const stringLiteral = formatExpression("to_lower_case('~A')", { dialect: "roarpath", maxLineLength: 100 });
    expect(stringLiteral).toBe("to_lower_case(`\"~A\"`)");

    const jsonLiteral = formatExpression("`{\"marker\":\"~\"}`", { dialect: "roarpath", maxLineLength: 100 });
    expect(jsonLiteral).toBe("`{\"marker\":\"~\"}`");
  });

  it("keeps let variables as $ while rendering root as ~ in roarpath mode", () => {
    const formatted = formatExpression("let $x = ~.foo in $x", {
      dialect: "roarpath",
      maxLineLength: 100,
    });
    expect(formatted).toBe("let $x = ~.foo in $x");
  });

  it("is idempotent for RoarPath output", () => {
    const once = formatExpression("foo[?@ == ~.bar]", {
      dialect: "roarpath",
      maxLineLength: 100,
    });
    const twice = formatExpression(once, {
      dialect: "roarpath",
      maxLineLength: 100,
    });
    expect(twice).toBe(once);
  });
});

function loadFixtures(dir: string): FixtureCase[] {
  const files = fs.readdirSync(dir);
  const inputs = files.filter((file) => file.endsWith(".input.jmespath")).sort();

  return inputs.map((inputFile) => {
    const base = inputFile.slice(0, -".input.jmespath".length);
    const expectedFile = `${base}.expected.jmespath`;
    const inputPath = path.join(dir, inputFile);
    const expectedPath = path.join(dir, expectedFile);

    if (!fs.existsSync(expectedPath)) {
      throw new Error(`Missing fixture pair for ${inputFile}`);
    }

    return {
      name: base,
      input: normalizeFixture(fs.readFileSync(inputPath, "utf8")),
      expected: normalizeFixture(fs.readFileSync(expectedPath, "utf8")),
    };
  });
}

function normalizeFixture(text: string): string {
  return text.replace(/\r\n/g, "\n").trim();
}
