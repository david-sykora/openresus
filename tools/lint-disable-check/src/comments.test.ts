import { describe, expect, it } from "vitest";

import { extractCssComments, extractScriptComments } from "./comments.js";

import type { RawComment } from "./directive.js";

function bodies(comments: readonly RawComment[]): readonly string[] {
  return comments.map((comment) => comment.body);
}

describe("extractScriptComments", () => {
  it("finds line and block comments with their style and 1-based line", () => {
    const text = ["const a = 1; // first", "/* second */", "", "const b = 2;"].join("\n");
    expect(extractScriptComments("a.ts", text)).toEqual([
      { style: "line", body: " first", line: 1 },
      { style: "block", body: " second ", line: 2 },
    ]);
  });

  it("ignores comment-like text inside string literals", () => {
    const text = [
      'const a = "// eslint-disable-next-line x -- y";',
      "const b = '/* eslint-disable */';",
      "const c = `",
      "// eslint-disable-next-line in a template",
      "`;",
    ].join("\n");
    expect(extractScriptComments("a.ts", text)).toEqual([]);
  });

  it("ignores comment-like text in template literal parts after a substitution", () => {
    const text = "const a = `${one} // eslint-disable-next-line x -- y ${two} /* z */`;";
    expect(extractScriptComments("a.ts", text)).toEqual([]);
  });

  it("finds a comment inside a template substitution", () => {
    const text = "const a = `${one /* inside */}`;";
    expect(bodies(extractScriptComments("a.ts", text))).toEqual([" inside "]);
  });

  it("ignores comment-like text in regular expression literals", () => {
    const text = "const a = /\\/\\/ eslint-disable/u;\nconst b = /[/*]/u; // real";
    expect(bodies(extractScriptComments("a.ts", text))).toEqual([" real"]);
  });

  it("finds comments before punctuation tokens and at the end of the file", () => {
    const text = ["function f(\n// before paren\n) {\n// in block\n}", "// last"].join("\n");
    expect(bodies(extractScriptComments("a.ts", text))).toEqual([
      " before paren",
      " in block",
      " last",
    ]);
  });

  it("finds each comment once, also when several precede one token", () => {
    const text = "// one\n// two\n/* three */ const a = 1;";
    expect(bodies(extractScriptComments("a.ts", text))).toEqual([" one", " two", " three "]);
  });

  it("ignores comment-like text in JSX text but finds JSX expression comments", () => {
    const text = [
      "const view = (",
      "  <div>",
      "    // eslint-disable-next-line x -- not a comment",
      "    {/* real */}",
      "  </div>",
      ");",
    ].join("\n");
    expect(bodies(extractScriptComments("view.tsx", text))).toEqual([" real "]);
  });

  it("parses plain script files of every supported extension", () => {
    for (const path of ["a.js", "a.mjs", "a.cjs", "a.ts", "a.tsx"]) {
      expect(bodies(extractScriptComments(path, "const a = 1; // here"))).toEqual([" here"]);
    }
  });

  it("reports the comments of a file with syntax errors", () => {
    expect(bodies(extractScriptComments("a.ts", "const = ; // still found"))).toContain(
      " still found",
    );
  });

  it("reads comments in generated files like in any other file", () => {
    expect(
      bodies(extractScriptComments("layout.generated.ts", "export const a = 1; // g")),
    ).toEqual([" g"]);
  });

  it("returns no comments for an empty file", () => {
    expect(extractScriptComments("a.ts", "")).toEqual([]);
  });
});

describe("extractCssComments", () => {
  it("finds block comments with their 1-based line, also multi-line ones", () => {
    const text = "a { color: red; }\n/* one */\nb {}\n/* two\nlines */";
    expect(extractCssComments(text)).toEqual([
      { style: "block", body: " one ", line: 2 },
      { style: "block", body: " two\nlines ", line: 4 },
    ]);
  });

  it("ignores comment-like text in quoted strings and unquoted url tokens", () => {
    const text = [
      'a::before { content: "/* stylelint-disable */"; }',
      "b::before { content: '/* stylelint-disable */'; }",
      "c { background: url(data:image/svg+xml;base64,/*x*/); }",
      'd { content: "escaped \\" /* still string */"; }',
    ].join("\n");
    expect(extractCssComments(text)).toEqual([]);
  });

  it("still finds comments after quoted urls and strings", () => {
    const text = 'a { background: url("x.png"); /* after */ }\nb { content: "x"; } /* later */';
    expect(bodies(extractCssComments(text))).toEqual([" after ", " later "]);
  });

  it("ends a string at a newline like the CSS grammar does", () => {
    const text = 'a { content: "broken\n/* found */ }';
    expect(bodies(extractCssComments(text))).toEqual([" found "]);
  });

  it("treats an unterminated comment as running to the end of the file", () => {
    expect(extractCssComments("a {}\n/* open")).toEqual([
      { style: "block", body: " open", line: 2 },
    ]);
  });

  it("returns no comments for an empty file", () => {
    expect(extractCssComments("")).toEqual([]);
  });
});
