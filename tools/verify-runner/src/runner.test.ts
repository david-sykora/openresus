import { describe, expect, it } from "vitest";

import { runChecks } from "./runner.js";

import type { CheckDefinition } from "./checks.js";
import type { ProcessOutcome, RunnerDeps } from "./runner.js";

interface Pending {
  readonly name: string;
  readonly finish: (outcome: ProcessOutcome) => void;
  readonly fail: (error: Error) => void;
}

interface MutableClock {
  value: number;
}

interface Harness {
  readonly deps: RunnerDeps;
  readonly started: string[];
  readonly writes: string[];
  readonly pending: Pending[];
  readonly clock: MutableClock;
}

function single(name: string): CheckDefinition {
  return { name, pnpmArguments: [name], threads: "single" };
}

function pool(name: string): CheckDefinition {
  return { name, pnpmArguments: [name], threads: "pool" };
}

function threaded(name: string, threads: number): CheckDefinition {
  return { name, pnpmArguments: [name], threads };
}

function createHarness(): Harness {
  const started: string[] = [];
  const writes: string[] = [];
  const pending: Pending[] = [];
  const clock: MutableClock = { value: 0 };
  const deps: RunnerDeps = {
    runProcess: (check) =>
      new Promise<ProcessOutcome>((resolve, reject) => {
        started.push(check.name);
        pending.push({ name: check.name, finish: resolve, fail: reject });
      }),
    now: () => clock.value,
    write: (text) => {
      writes.push(text);
    },
  };
  return { deps, started, writes, pending, clock };
}

function pendingOf(harness: Harness, name: string): Pending {
  const found = harness.pending.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`${name} was not started`);
  }
  return found;
}

async function settle(): Promise<void> {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

const OK: ProcessOutcome = { exitCode: 0, output: "fine\n" };

describe("runner", () => {
  it("starts all checks at once when the budget allows it", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b"), single("c")], 3, harness.deps);
    await settle();
    expect(harness.started).toEqual(["a", "b", "c"]);
    for (const entry of harness.pending) {
      entry.finish(OK);
    }
    const summary = await run;
    expect(summary.exitCode).toBe(0);
  });

  it("never runs more units than the budget at the same time", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b"), single("c")], 2, harness.deps);
    await settle();
    expect(harness.started).toEqual(["a", "b"]);
    pendingOf(harness, "a").finish(OK);
    await settle();
    expect(harness.started).toEqual(["a", "b", "c"]);
    pendingOf(harness, "b").finish(OK);
    pendingOf(harness, "c").finish(OK);
    await run;
  });

  it("with a budget of 1 the checks run one after another in the given order", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b")], 1, harness.deps);
    await settle();
    expect(harness.started).toEqual(["a"]);
    pendingOf(harness, "a").finish(OK);
    await settle();
    expect(harness.started).toEqual(["a", "b"]);
    pendingOf(harness, "b").finish(OK);
    await run;
  });

  it("a check with a worker pool counts for half the budget", async () => {
    const harness = createHarness();
    const run = runChecks([pool("tests"), single("a"), single("b"), single("c")], 4, harness.deps);
    await settle();
    expect(harness.started).toEqual(["tests", "a", "b"]);
    pendingOf(harness, "b").finish(OK);
    await settle();
    expect(harness.started).toEqual(["tests", "a", "b", "c"]);
    for (const name of ["tests", "a", "c"]) {
      pendingOf(harness, name).finish(OK);
    }
    await run;
  });

  it("a check with a fixed thread count takes that many units and the rest wait for free units", async () => {
    const harness = createHarness();
    const run = runChecks(
      [pool("tests"), threaded("lint", 4), single("a"), single("b"), single("c")],
      10,
      harness.deps,
    );
    await settle();
    // pool 5 + lint 4 = 9 of 10 units; one single check fits, the others wait.
    expect(harness.started).toEqual(["tests", "lint", "a"]);
    pendingOf(harness, "lint").finish(OK);
    await settle();
    expect(harness.started).toEqual(["tests", "lint", "a", "b", "c"]);
    for (const name of ["tests", "a", "b", "c"]) {
      pendingOf(harness, name).finish(OK);
    }
    const summary = await run;
    expect(summary.exitCode).toBe(0);
  });

  it("runs every check to the end when one fails and exits non-zero", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b"), single("c")], 1, harness.deps);
    await settle();
    pendingOf(harness, "a").finish({ exitCode: 1, output: "boom\n" });
    await settle();
    pendingOf(harness, "b").finish(OK);
    await settle();
    pendingOf(harness, "c").finish(OK);
    const summary = await run;
    expect(harness.started).toEqual(["a", "b", "c"]);
    expect(summary.exitCode).toBe(1);
    expect(summary.results.map((result) => result.exitCode)).toEqual([1, 0, 0]);
  });

  it("a check that cannot be started fails and the others still run", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b")], 2, harness.deps);
    await settle();
    pendingOf(harness, "a").fail(new Error("spawn pnpm ENOENT"));
    pendingOf(harness, "b").finish(OK);
    const summary = await run;
    expect(summary.exitCode).toBe(1);
    expect(summary.results[0]?.output).toContain("spawn pnpm ENOENT");
  });

  it("writes each finished check as one block, then the summary", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b")], 2, harness.deps);
    await settle();
    harness.clock.value = 2000;
    pendingOf(harness, "b").finish({ exitCode: 0, output: "b1\nb2\n" });
    await settle();
    harness.clock.value = 3000;
    pendingOf(harness, "a").finish({ exitCode: 0, output: "a1\n" });
    await run;
    expect(harness.writes).toHaveLength(3);
    expect(harness.writes[0]).toBe("[b] passed in 2.0s\n[b] b1\n[b] b2\n");
    expect(harness.writes[1]).toBe("[a] passed in 3.0s\n[a] a1\n");
    expect(harness.writes[2]).toContain("verify: all 2 checks passed in 3.0s.");
  });

  it("keeps the results in the order of the definitions", async () => {
    const harness = createHarness();
    const run = runChecks([single("a"), single("b")], 2, harness.deps);
    await settle();
    pendingOf(harness, "b").finish(OK);
    pendingOf(harness, "a").finish(OK);
    const summary = await run;
    expect(summary.results.map((result) => result.name)).toEqual(["a", "b"]);
  });

  it("a check that costs more than the budget runs alone", async () => {
    const harness = createHarness();
    const run = runChecks([pool("tests"), single("a")], 1, harness.deps);
    await settle();
    expect(harness.started).toEqual(["tests"]);
    pendingOf(harness, "tests").finish(OK);
    await settle();
    pendingOf(harness, "a").finish(OK);
    await run;
  });
});
