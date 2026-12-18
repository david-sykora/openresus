import { describe, expect, it } from "vitest";

import {
  FORK_PULL_REQUEST_NOTICE,
  MISSING_DENYLIST_WARNING,
  isCi,
  isForkPullRequest,
  runCli,
} from "./cli.js";

import type { BrandGuardEnv } from "./cli.js";
import type { SystemAccess } from "./system.js";

const encoder = new TextEncoder();

interface FakeSystemOptions {
  readonly workingFiles?: ReadonlyMap<string, string>;
  readonly stagedFiles?: ReadonlyMap<string, string>;
  readonly textFiles?: ReadonlyMap<string, string>;
}

function fakeSystem(options: FakeSystemOptions): SystemAccess {
  const working = options.workingFiles ?? new Map<string, string>();
  const staged = options.stagedFiles ?? new Map<string, string>();
  const text = options.textFiles ?? new Map<string, string>();
  return {
    listRepositoryFiles: (): readonly string[] => [...working.keys()],
    listStagedFiles: (): readonly string[] => [...staged.keys()],
    readWorkingFile: (path: string): Uint8Array => encoder.encode(working.get(path) ?? ""),
    readStagedFile: (path: string): Uint8Array => encoder.encode(staged.get(path) ?? ""),
    readTextFile: (path: string): string | undefined => text.get(path),
  };
}

interface RunResult {
  readonly code: number;
  readonly output: readonly string[];
}

function run(
  args: readonly string[],
  system: SystemAccess,
  env: BrandGuardEnv = { BRANDGUARD_DENYLIST: "acme" },
): RunResult {
  const output: string[] = [];
  const code = runCli({
    args,
    env,
    system,
    writeOut: (line: string): void => {
      output.push(line);
    },
  });
  return { code, output };
}

describe("runCli", () => {
  it("returns 0 and reports clean when nothing matches", () => {
    const result = run(["files"], fakeSystem({ workingFiles: new Map([["a.ts", "clean"]]) }));
    expect(result.code).toBe(0);
    expect(result.output).toEqual(["brand-guard: clean"]);
  });

  it("returns 1 and prints file and line of violations for working files", () => {
    const result = run(["files"], fakeSystem({ workingFiles: new Map([["a.ts", "x acme"]]) }));
    expect(result.code).toBe(1);
    expect(result.output[0]).toBe("a.ts:1 [content] holds a name of the denylist");
    expect(result.output.join("\n")).not.toContain("acme");
  });

  it("scans staged content in staged mode", () => {
    const system = fakeSystem({
      workingFiles: new Map([["a.ts", "clean"]]),
      stagedFiles: new Map([["a.ts", "acme"]]),
    });
    expect(run(["staged"], system).code).toBe(1);
  });

  it("never scans the local denylist file itself", () => {
    const system = fakeSystem({ workingFiles: new Map([[".brandguard", "acme"]]) });
    expect(run(["files"], system).code).toBe(0);
  });

  it("scans the commit message file in commit-msg mode", () => {
    const system = fakeSystem({ textFiles: new Map([["MSG", "feat: acme"]]) });
    expect(run(["commit-msg", "MSG"], system).code).toBe(1);
    expect(run(["commit-msg", "MISSING"], system).code).toBe(2);
    expect(run(["commit-msg"], system).code).toBe(2);
  });

  it("uses the local denylist file when the environment variable is not set", () => {
    const system = fakeSystem({
      workingFiles: new Map([["a.ts", "gizmo"]]),
      textFiles: new Map([[".brandguard", "gizmo"]]),
    });
    expect(run(["files"], system, {}).code).toBe(1);
  });

  it("returns 2 for an unknown mode", () => {
    expect(run(["unknown"], fakeSystem({})).code).toBe(2);
  });

  it("warns and passes without a denylist outside CI", () => {
    const system = fakeSystem({ workingFiles: new Map([["a.ts", "acme"]]) });
    for (const env of [{}, { CI: "" }, { CI: "false" }, { CI: "0" }]) {
      const result = run(["files"], system, env);
      expect(result.code).toBe(0);
      expect(result.output).toEqual([`brand-guard: ${MISSING_DENYLIST_WARNING}`]);
    }
    expect(run(["files"], system, { BRANDGUARD_DENYLIST: "# only a comment" }).code).toBe(0);
  });

  it("fails without a denylist in CI", () => {
    const result = run(["files"], fakeSystem({}), { CI: "true" });
    expect(result.code).toBe(2);
    expect(result.output[0]).toContain("BRANDGUARD_DENYLIST must be set");
  });

  it("recognises CI from the CI variable", () => {
    expect(isCi({ CI: "true" })).toBe(true);
    expect(isCi({ CI: "1" })).toBe(true);
    expect(isCi({ CI: " FALSE " })).toBe(false);
    expect(isCi({})).toBe(false);
  });

  it("a run in CI for a pull request from a fork without a list passes with the notice", () => {
    const system = fakeSystem({ workingFiles: new Map([["a.ts", "acme"]]) });
    for (const mode of ["files", "staged"]) {
      const result = run([mode], system, {
        CI: "true",
        BRANDGUARD_DENYLIST: "",
        BRANDGUARD_FORK_PULL_REQUEST: "true",
      });
      expect(result.code).toBe(0);
      expect(result.output).toEqual([`brand-guard: ${FORK_PULL_REQUEST_NOTICE}`]);
    }
    expect(FORK_PULL_REQUEST_NOTICE).toContain("maintainer runs the full brand guard");
  });

  it("the same run without the fork marker fails, also for a push to main", () => {
    const system = fakeSystem({ workingFiles: new Map([["a.ts", "acme"]]) });
    for (const marker of [undefined, "", "false", "0"]) {
      const result = run(["files"], system, {
        CI: "true",
        BRANDGUARD_DENYLIST: "",
        BRANDGUARD_FORK_PULL_REQUEST: marker,
      });
      expect(result.code).toBe(2);
      expect(result.output[0]).toContain("BRANDGUARD_DENYLIST must be set");
    }
  });

  it("the fork marker does not switch the check off when a list is present", () => {
    const system = fakeSystem({ workingFiles: new Map([["a.ts", "x acme"]]) });
    const result = run(["files"], system, {
      CI: "true",
      BRANDGUARD_DENYLIST: "acme",
      BRANDGUARD_FORK_PULL_REQUEST: "true",
    });
    expect(result.code).toBe(1);
  });

  it("an empty list variable counts as not set and the local file is read next", () => {
    const system = fakeSystem({
      workingFiles: new Map([["a.ts", "x acme"]]),
      textFiles: new Map([[".brandguard", "acme"]]),
    });
    for (const empty of ["", "  \n"]) {
      const result = run(["files"], system, { CI: "true", BRANDGUARD_DENYLIST: empty });
      expect(result.code).toBe(1);
      expect(result.output[0]).toContain("a.ts:1");
    }
  });

  it("recognises the fork marker only when it says true", () => {
    expect(isForkPullRequest({ BRANDGUARD_FORK_PULL_REQUEST: " True " })).toBe(true);
    expect(isForkPullRequest({ BRANDGUARD_FORK_PULL_REQUEST: "false" })).toBe(false);
    expect(isForkPullRequest({ BRANDGUARD_FORK_PULL_REQUEST: "" })).toBe(false);
    expect(isForkPullRequest({})).toBe(false);
  });

  it("returns 1 for a binary file that cannot be checked", () => {
    const system: SystemAccess = {
      ...fakeSystem({ workingFiles: new Map([["x.bin", ""]]) }),
      readWorkingFile: (): Uint8Array => Uint8Array.from([0x47, 0x49, 0x46, 0]),
    };
    const result = run(["files"], system);
    expect(result.code).toBe(1);
    expect(result.output[0]).toMatch(/^x\.bin \[metadata\] cannot be checked: unsupported/);
    expect(result.output[1]).toContain("0 violation(s), 1 file(s) that cannot be checked");
  });

  it("rethrows unexpected errors", () => {
    const broken: SystemAccess = {
      ...fakeSystem({}),
      listRepositoryFiles: (): readonly string[] => {
        throw new Error("git failed");
      },
    };
    expect(() => run(["files"], broken)).toThrow("git failed");
  });
});
