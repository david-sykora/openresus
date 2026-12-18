import { describe, expect, it } from "vitest";

import { classifyComment } from "./directive.js";

import type { CommentStyle, DirectiveResult } from "./directive.js";

function classify(style: CommentStyle, body: string): DirectiveResult {
  return classifyComment({ style, body, line: 1 });
}

function messageOf(result: DirectiveResult): string {
  if (result.kind !== "rejected") {
    throw new Error(`expected a rejected directive, got ${result.kind}`);
  }
  return result.message;
}

describe("classifyComment: allowed forms", () => {
  it("accepts a line comment with one eslint rule and a reason", () => {
    expect(
      classify("line", " eslint-disable-next-line security/detect-x -- built from literals"),
    ).toEqual({
      kind: "allowed",
      tool: "eslint",
      rule: "security/detect-x",
      reason: "built from literals",
    });
  });

  it("accepts a block comment with one stylelint rule and a reason", () => {
    expect(
      classify("block", " stylelint-disable-next-line declaration-no-important -- third party "),
    ).toEqual({
      kind: "allowed",
      tool: "stylelint",
      rule: "declaration-no-important",
      reason: "third party",
    });
  });

  it("accepts scoped rule names and a reason that contains dashes", () => {
    expect(
      classify("line", "eslint-disable-next-line @typescript-eslint/no-unsafe-call -- see a -- b"),
    ).toEqual({
      kind: "allowed",
      tool: "eslint",
      rule: "@typescript-eslint/no-unsafe-call",
      reason: "see a -- b",
    });
  });

  it("ignores comments that are not suppressions", () => {
    expect(classify("line", " an ordinary comment")).toEqual({ kind: "none" });
    expect(classify("block", "* JSDoc eslint-disable-next-line mentioned in text")).toEqual({
      kind: "none",
    });
    expect(classify("line", " eslint-disable-next-lines are discussed here")).toEqual({
      kind: "none",
    });
    expect(classify("line", " eslint-disable: not a directive")).toEqual({ kind: "none" });
    expect(classify("line", " eslint-disablement")).toEqual({ kind: "none" });
    expect(classify("line", "")).toEqual({ kind: "none" });
  });
});

describe("classifyComment: rejected forms", () => {
  it("rejects eslint-disable block or file comments", () => {
    expect(messageOf(classify("block", " eslint-disable "))).toMatch(
      /^eslint-disable is not allowed/,
    );
    expect(messageOf(classify("line", " eslint-disable security/x -- why"))).toMatch(
      /^eslint-disable is not allowed/,
    );
  });

  it("rejects eslint-disable-line", () => {
    expect(messageOf(classify("line", " eslint-disable-line some-rule -- why"))).toMatch(
      /^eslint-disable-line is not allowed/,
    );
  });

  it("rejects eslint-enable", () => {
    expect(messageOf(classify("block", " eslint-enable "))).toMatch(
      /^eslint-enable is not allowed/,
    );
  });

  it("rejects the same forms for stylelint", () => {
    expect(messageOf(classify("block", " stylelint-disable "))).toMatch(
      /^stylelint-disable is not allowed/,
    );
    expect(messageOf(classify("block", " stylelint-disable-line a -- why "))).toMatch(
      /^stylelint-disable-line is not allowed/,
    );
    expect(messageOf(classify("block", " stylelint-enable "))).toMatch(
      /^stylelint-enable is not allowed/,
    );
  });

  it("rejects an eslint directive written as a block comment", () => {
    expect(messageOf(classify("block", " eslint-disable-next-line a -- why "))).toMatch(
      /must be written as a `\/\/` line comment/,
    );
  });

  it("rejects a stylelint directive written as a line comment", () => {
    expect(messageOf(classify("line", " stylelint-disable-next-line a -- why"))).toMatch(
      /must be written as a `\/\* \*\/` block comment/,
    );
  });

  it("rejects a directive that spans several lines", () => {
    expect(messageOf(classify("block", " stylelint-disable-next-line a --\n why "))).toMatch(
      /single line/,
    );
  });

  it("rejects several rules in one comment", () => {
    for (const rules of ["a, b", "a,b", "a b"]) {
      expect(messageOf(classify("line", ` eslint-disable-next-line ${rules} -- why`))).toMatch(
        /exactly one rule, found several/,
      );
    }
    expect(messageOf(classify("line", " eslint-disable-next-line a, b"))).toMatch(
      /exactly one rule, found several/,
    );
  });

  it("rejects a missing rule", () => {
    expect(messageOf(classify("line", " eslint-disable-next-line"))).toMatch(/exactly one rule/);
    expect(messageOf(classify("line", " eslint-disable-next-line -- reason only"))).toMatch(
      /exactly one rule/,
    );
  });

  it("rejects a missing or empty reason", () => {
    expect(messageOf(classify("line", " eslint-disable-next-line some-rule"))).toMatch(
      /some-rule needs a reason/,
    );
    expect(messageOf(classify("line", " eslint-disable-next-line some-rule --"))).toMatch(
      /needs a reason/,
    );
    expect(messageOf(classify("line", " eslint-disable-next-line some-rule --   "))).toMatch(
      /needs a reason/,
    );
    expect(messageOf(classify("block", " stylelint-disable-next-line some-rule "))).toMatch(
      /needs a reason/,
    );
  });

  it("rejects an invalid rule name", () => {
    expect(messageOf(classify("line", " eslint-disable-next-line (nope) -- why"))).toMatch(
      /invalid rule name "\(nope\)"/,
    );
  });
});

describe("classifyComment: inline configuration and coverage pragmas", () => {
  function pragmaOf(result: DirectiveResult): string {
    if (result.kind !== "pragma") {
      throw new Error(`expected a pragma, got ${result.kind}`);
    }
    return `${result.tool}:${result.rule}`;
  }

  it("recognises an inline ESLint configuration comment", () => {
    expect(pragmaOf(classify("block", ' eslint no-console: "off" '))).toBe(
      "inline-config:eslint-config",
    );
    expect(pragmaOf(classify("block", "eslint eqeqeq: 0"))).toBe("inline-config:eslint-config");
  });

  it("recognises eslint-env and global comments", () => {
    expect(pragmaOf(classify("block", " eslint-env node "))).toBe("inline-config:eslint-env");
    expect(pragmaOf(classify("block", " global window, document "))).toBe("inline-config:global");
    expect(pragmaOf(classify("block", " globals foo:true "))).toBe("inline-config:global");
  });

  it("recognises the coverage pragmas of v8, istanbul and c8 in both comment styles", () => {
    for (const style of ["line", "block"] as const) {
      expect(pragmaOf(classify(style, " v8 ignore next "))).toBe("coverage:v8 ignore");
      expect(pragmaOf(classify(style, " v8 ignore start -- reason"))).toBe("coverage:v8 ignore");
      expect(pragmaOf(classify(style, " istanbul ignore else "))).toBe("coverage:istanbul ignore");
      expect(pragmaOf(classify(style, " c8 ignore stop "))).toBe("coverage:c8 ignore");
    }
  });

  it("keeps the comment text for the report", () => {
    expect(classify("line", " v8 ignore next ")).toEqual({
      kind: "pragma",
      tool: "coverage",
      rule: "v8 ignore",
      text: "v8 ignore next",
    });
  });

  it("ESLint reads inline configuration only from block comments", () => {
    expect(classify("line", " eslint no-console: off")).toEqual({ kind: "none" });
    expect(classify("line", " eslint-env node")).toEqual({ kind: "none" });
    expect(classify("line", " global window")).toEqual({ kind: "none" });
  });

  it("ignores ordinary text that only resembles a pragma", () => {
    for (const body of [
      "* eslint no-console: off",
      " globally unique",
      " v8 ignored values",
      " istanbulignore",
      " c8 is a coverage tool",
      " global",
    ]) {
      expect(classify("block", body)).toEqual({ kind: "none" });
    }
  });
});
