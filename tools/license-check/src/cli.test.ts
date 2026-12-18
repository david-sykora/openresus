import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { LicenseCheckError } from "./errors.js";

import type { SystemAccess } from "./system.js";

const ROOT = "/repo";

const ALLOWED_TEXT = JSON.stringify({ licenses: ["MIT", "ISC"] });
const NO_EXCEPTIONS_TEXT = JSON.stringify({ exceptions: [] });

interface InventoryRow {
  readonly name: string;
  readonly version: string;
  readonly license: string;
}

function inventory(rows: readonly InventoryRow[]): string {
  const entries = rows.map((row) => [
    row.license,
    [
      {
        name: row.name,
        versions: [row.version],
        paths: [`${ROOT}/node_modules/${row.name}`],
        license: row.license,
      },
    ],
  ]);
  return JSON.stringify(Object.fromEntries(entries));
}

interface FakeOptions {
  readonly files?: ReadonlyMap<string, string>;
  readonly licenses?: string | Error;
}

function fakeSystem(options: FakeOptions): SystemAccess {
  const files = options.files ?? new Map<string, string>();
  return {
    repositoryRoot: ROOT,
    readTextFile: (path: string): string | undefined => files.get(path),
    listLicenses: (): string => {
      const licenses = options.licenses ?? "{}";
      if (licenses instanceof Error) {
        throw licenses;
      }
      return licenses;
    },
  };
}

function configFiles(exceptionsText = NO_EXCEPTIONS_TEXT): ReadonlyMap<string, string> {
  return new Map([
    ["tools/license-check/allowed-licenses.json", ALLOWED_TEXT],
    ["tools/license-check/exceptions.json", exceptionsText],
  ]);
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

describe("runCli", () => {
  it("returns 0 when every package is allowed", () => {
    const system = fakeSystem({
      files: configFiles(),
      licenses: inventory([
        { name: "a", version: "1.0.0", license: "MIT" },
        { name: "b", version: "2.0.0", license: "ISC" },
      ]),
    });
    expect(run(system)).toEqual({
      code: 0,
      output: ["license-check: 2 installed package version(s) ok"],
    });
  });

  it("returns 1 and lists each violating package with its path", () => {
    const system = fakeSystem({
      files: configFiles(),
      licenses: inventory([
        { name: "a", version: "1.0.0", license: "MIT" },
        { name: "bad", version: "3.0.0", license: "GPL-2.0-only" },
      ]),
    });
    const result = run(system);
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe(
      "bad@3.0.0 [GPL-2.0-only]: licence is not on the allow list (path: node_modules/bad)",
    );
    expect(result.output[1]).toContain("1 problem(s) in 2 installed package version(s)");
  });

  it("accepts a package covered by an exception", () => {
    const exceptions = JSON.stringify({
      exceptions: [
        { name: "bad", versionRange: "^3.0.0", license: "GPL-2.0-only", reason: "checked" },
      ],
    });
    const system = fakeSystem({
      files: configFiles(exceptions),
      licenses: inventory([{ name: "bad", version: "3.0.0", license: "GPL-2.0-only" }]),
    });
    expect(run(system).code).toBe(0);
  });

  it("returns 1 and names an unused exception", () => {
    const exceptions = JSON.stringify({
      exceptions: [
        { name: "gone", versionRange: "^1.0.0", license: "GPL-2.0-only", reason: "checked" },
      ],
    });
    const system = fakeSystem({
      files: configFiles(exceptions),
      licenses: inventory([{ name: "a", version: "1.0.0", license: "MIT" }]),
    });
    const result = run(system);
    expect(result.code).toBe(1);
    expect(result.output[0]).toContain("unused exception gone@^1.0.0 [GPL-2.0-only]");
  });

  it("returns 2 for arguments", () => {
    const result = run(fakeSystem({ files: configFiles() }), ["--fix"]);
    expect(result.code).toBe(2);
    expect(result.output).toEqual(["license-check: Usage: license-check (takes no arguments)"]);
  });

  it.each([
    ["allowed-licenses.json", "tools/license-check/allowed-licenses.json"],
    ["exceptions.json", "tools/license-check/exceptions.json"],
  ])("returns 2 when %s is missing", (_description, missing) => {
    const files = new Map(configFiles());
    files.delete(missing);
    const result = run(fakeSystem({ files }));
    expect(result.code).toBe(2);
    expect(result.output).toEqual([`license-check: ${missing} does not exist`]);
  });

  it("returns 2 for an invalid allow list", () => {
    const files = new Map(configFiles());
    files.set("tools/license-check/allowed-licenses.json", '{"licenses":[]}');
    expect(run(fakeSystem({ files })).code).toBe(2);
  });

  it("returns 2 for invalid exceptions", () => {
    const files = new Map(configFiles());
    files.set("tools/license-check/exceptions.json", "{nope");
    expect(run(fakeSystem({ files })).code).toBe(2);
  });

  it("returns 2 when the pnpm output is not valid", () => {
    const system = fakeSystem({ files: configFiles(), licenses: "not json" });
    const result = run(system);
    expect(result.code).toBe(2);
    expect(result.output[0]).toContain("output of pnpm licenses list --json is not valid JSON");
  });

  it("returns 2 when pnpm fails", () => {
    const system = fakeSystem({
      files: configFiles(),
      licenses: new LicenseCheckError('"pnpm licenses list --json" failed: no lockfile'),
    });
    expect(run(system)).toEqual({
      code: 2,
      output: ['license-check: "pnpm licenses list --json" failed: no lockfile'],
    });
  });

  it("rethrows unexpected errors", () => {
    const system = fakeSystem({ files: configFiles(), licenses: new TypeError("bug") });
    expect(() => run(system)).toThrow(TypeError);
  });
});
