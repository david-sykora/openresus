import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";

import type { SystemAccess } from "./system.js";

const MATRIX_HEADER = ["| Requirement | Spec | Tests | Status |", "| --- | --- | --- | --- |"];

function matrix(...rows: readonly string[]): string {
  return [...MATRIX_HEADER, ...rows].join("\n");
}

/** Builds a test call without writing the call syntax literally (this file is itself scanned). */
function testCall(name: string, title: string): string {
  return `${name}("${title}", () => {});`;
}

function fakeSystem(files: ReadonlyMap<string, string>, listed?: readonly string[]): SystemAccess {
  return {
    listFiles: (): readonly string[] => listed ?? [...files.keys()],
    readTextFile: (path: string): string | undefined => files.get(path),
  };
}

interface RunResult {
  readonly code: number;
  readonly output: readonly string[];
}

function run(system: SystemAccess, args: readonly string[] = []): RunResult {
  const output: string[] = [];
  const code = runCli({
    args,
    system,
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output };
}

const GOOD_FILES = new Map([
  ["docs/devices/x/conformance.md", matrix("| X-AAA-001 | [a.md](a.md) | - | todo |")],
  ["docs/devices/x/a.md", "| X-AAA-001 | Rule |"],
  ["docs/devices/x/README.md", "| X-ZZZ-999 | readme rows are not definitions |"],
  ["docs/devices/x/open-questions.md", "| X-ZZZ-998 | not a definition |"],
  ["packages/p/src/a.test.ts", testCall("it", "X-AAA-001 works")],
]);

describe("runCli", () => {
  it("exits 0 and prints a summary when everything agrees", () => {
    const result = run(fakeSystem(GOOD_FILES));
    expect(result).toEqual({
      code: 0,
      output: ["conformance-check: clean (1 device(s), 1 requirement(s), 1 test file(s))"],
    });
  });

  it("exits 1 and prints one path:line: message line per problem, then a summary", () => {
    const files = new Map(GOOD_FILES);
    files.set("docs/devices/x/a.md", "| X-AAA-001 | Rule |\n| X-AAA-002 | Rule |");
    files.set("packages/p/src/b.test.ts", `\n${testCall("it", "X-AAA-777 unknown")}`);
    const result = run(fakeSystem(files));
    expect(result.code).toBe(1);
    expect(result.output).toEqual([
      "docs/devices/x/a.md:2: X-AAA-002: defined here but missing from the matrix (docs/devices/x/conformance.md)",
      "packages/p/src/b.test.ts:2: X-AAA-777: test title references a requirement that is not defined in any specification",
      "conformance-check: 2 problem(s) in 1 device(s)",
    ]);
  });

  it("reads every device folder that has a conformance.md", () => {
    const files = new Map(GOOD_FILES);
    files.set("docs/devices/y/conformance.md", matrix("| Y-BBB-001 | [a.md](a.md) | - | todo |"));
    files.set("docs/devices/y/b.md", "| Y-BBB-001 | Rule |");
    files.set("docs/devices/no-matrix/c.md", "| Z-CCC-001 | folder without a matrix is skipped |");
    expect(run(fakeSystem(files))).toEqual({
      code: 0,
      output: ["conformance-check: clean (2 device(s), 2 requirement(s), 1 test file(s))"],
    });
  });

  it("does not read Markdown files in sub folders of a device folder", () => {
    const files = new Map(GOOD_FILES);
    files.set(
      "docs/devices/x/sub/d.md",
      "| X-AAA-050 | nested files are not specification files |",
    );
    expect(run(fakeSystem(files)).code).toBe(0);
  });

  it("checks titles across devices", () => {
    const files = new Map(GOOD_FILES);
    files.set("docs/devices/y/conformance.md", matrix("| Y-BBB-001 | [b.md](b.md) | - | todo |"));
    files.set("docs/devices/y/b.md", "| Y-BBB-001 | Rule |");
    files.set("e2e/journeys/j.spec.ts", testCall("test", "Y-BBB-001 journey"));
    expect(run(fakeSystem(files)).code).toBe(0);
  });

  it("counts requirements defined by primary, trailing and marker forms", () => {
    const files = new Map(GOOD_FILES);
    files.set(
      "docs/devices/x/conformance.md",
      matrix(
        "| X-AAA-001 | [a.md](a.md) | - | todo |",
        "| X-AAA-002 | [a.md](a.md) | - | todo |",
        "| X-AAA-003 | [a.md](a.md) | - | todo |",
      ),
    );
    files.set(
      "docs/devices/x/a.md",
      ["| X-AAA-001 | Rule |", "| Control | LED | X-AAA-002 |", "Prose rule. (X-AAA-003)"].join(
        "\n",
      ),
    );
    expect(run(fakeSystem(files))).toEqual({
      code: 0,
      output: ["conformance-check: clean (1 device(s), 3 requirement(s), 1 test file(s))"],
    });
  });

  it("reports a trailing-form requirement that is missing from the matrix", () => {
    const files = new Map(GOOD_FILES);
    files.set("docs/devices/x/a.md", "| X-AAA-001 | Rule |\n| Control | LED | X-AAA-002 |");
    expect(run(fakeSystem(files)).output[0]).toBe(
      "docs/devices/x/a.md:2: X-AAA-002: defined here but missing from the matrix (docs/devices/x/conformance.md)",
    );
  });

  it("exits 2 for arguments", () => {
    expect(run(fakeSystem(GOOD_FILES), ["--fix"])).toEqual({
      code: 2,
      output: ["conformance-check: Usage: conformance-check (takes no arguments)"],
    });
  });

  it("exits 2 when no device has a conformance matrix", () => {
    const result = run(fakeSystem(new Map([["README.md", "x"]])));
    expect(result.code).toBe(2);
    expect(result.output[0]).toContain("no docs/devices/<id>/conformance.md found");
  });

  it("exits 2 when a listed file cannot be read", () => {
    const system = fakeSystem(GOOD_FILES, [...GOOD_FILES.keys(), "docs/devices/x/gone.md"]);
    expect(run(system)).toEqual({
      code: 2,
      output: ["conformance-check: cannot read docs/devices/x/gone.md"],
    });
  });

  it("rethrows unexpected errors", () => {
    const system: SystemAccess = {
      listFiles: (): readonly string[] => {
        throw new TypeError("boom");
      },
      readTextFile: (): string | undefined => undefined,
    };
    expect(() => run(system)).toThrow("boom");
  });
});
