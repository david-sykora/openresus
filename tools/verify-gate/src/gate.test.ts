import { describe, expect, it } from "vitest";

import {
  COMMIT_1,
  TREE_A,
  TREE_B,
  createControlledRunner,
  createFakeGit,
  createFakeRepository,
  createFakeRunner,
  createFakeStore,
  createSteppingClock,
} from "./fakes.test-support.js";
import { EXIT_FAILED, EXIT_REFUSED, runGate } from "./gate.js";
import { evaluateStamp } from "./stamp.js";

import type { ControlledRunner, FakeRepository, FakeStore } from "./fakes.test-support.js";
import type { CommandRunner } from "./ports.js";

interface RunnerLike {
  readonly run: CommandRunner;
}

interface Harness {
  readonly repository: FakeRepository;
  readonly store: FakeStore;
  readonly runner: RunnerLike;
  readonly output: string[];
  readonly controller: AbortController;
  run(): Promise<number>;
}

function createHarness(
  repositoryOverrides: Partial<FakeRepository> = {},
  runner: RunnerLike = createFakeRunner(),
): Harness {
  const repository = createFakeRepository(repositoryOverrides);
  const store = createFakeStore();
  const output: string[] = [];
  const controller = new AbortController();
  return {
    repository,
    store,
    runner,
    output,
    controller,
    run: (): Promise<number> =>
      runGate({
        git: createFakeGit(repository),
        store,
        runCommand: runner.run,
        clock: createSteppingClock(Date.parse("2026-10-15T10:00:00.000Z"), 1000),
        write: (text) => output.push(text),
        signal: controller.signal,
        runId: "run-7",
      }),
  };
}

describe("gate run", () => {
  it("refuses a dirty tree and lists modified, staged and untracked paths", async () => {
    const runner = createFakeRunner();
    const harness = createHarness(
      { dirty: ["src/modified.ts", "src/staged.ts", "new-file.ts"] },
      runner,
    );
    expect(await harness.run()).toBe(EXIT_REFUSED);
    const text = harness.output.join("");
    expect(text).toContain("src/modified.ts");
    expect(text).toContain("src/staged.ts");
    expect(text).toContain("new-file.ts");
    expect(runner.started).toEqual([]);
    expect(harness.store.stamps.size).toBe(0);
  });

  it("treats a command that cannot be started as failed and logs the reason", async () => {
    const harness = createHarness({}, createFakeRunner({}, ["e2e"]));
    expect(await harness.run()).toBe(EXIT_FAILED);
    expect(harness.output.join("")).toContain("FAIL  e2e");
    const logs = [...harness.store.logs.entries()].filter(([name]) => name.endsWith("-e2e.log"));
    expect(logs[0]?.[1]).toContain("could not run: spawn failed");
  });

  it("prints one block per command and a summary with durations", async () => {
    const harness = createHarness();
    expect(await harness.run()).toBe(0);
    const text = harness.output.join("");
    for (const name of ["verify", "e2e", "e2e:visual"]) {
      expect(text).toContain(`[${name}] passed in`);
      expect(text).toContain(`[${name}] output of ${name}`);
      expect(text).toContain(`[${name}] full output: .verify-gate/logs/`);
    }
    expect(text).toContain("gate summary");
    expect(text).toContain("PASS  verify");
    expect(text).toContain("gate: all 3 commands passed");
  });

  it("writes each full output to a log file named after the tree and the command", async () => {
    const harness = createHarness();
    await harness.run();
    const names = [...harness.store.logs.keys()];
    expect(names).toHaveLength(3);
    expect(names.every((name) => name.startsWith(TREE_A.slice(0, 12)))).toBe(true);
    expect(names.some((name) => name.endsWith("-e2e-visual.log"))).toBe(true);
  });
});

describe("stamp writing", () => {
  it("writes a valid stamp for the tree hash only after full success", async () => {
    const harness = createHarness();
    expect(await harness.run()).toBe(0);
    const raw = harness.store.stamps.get(TREE_A);
    expect(raw).toBeDefined();
    const verdict = evaluateStamp(raw ?? "", TREE_A);
    expect(verdict.kind).toBe("valid");
    if (verdict.kind === "valid") {
      expect(verdict.stamp.commit).toBe(COMMIT_1);
      expect(verdict.stamp.startedAt).toBe("2026-10-15T10:00:00.000Z");
      expect(verdict.stamp.commands.map((command) => command.name)).toEqual([
        "verify",
        "e2e",
        "e2e:visual",
      ]);
      expect(verdict.stamp.commands[0]?.logPath).toContain(".verify-gate/logs/");
    }
  });

  it("writes no stamp when a command failed", async () => {
    const harness = createHarness({}, createFakeRunner({ "e2e:visual": 1 }));
    expect(await harness.run()).toBe(EXIT_FAILED);
    expect(harness.store.stamps.size).toBe(0);
    expect(harness.output.join("")).toContain("no stamp written: a command failed");
  });

  it("writes no stamp when HEAD moved during the run", async () => {
    let reads = 0;
    const harness = createHarness({
      onHeadTree: (repository) => {
        reads += 1;
        // The first read is at the start; the next one is the check before the stamp.
        if (reads === 1) {
          repository.tree = TREE_B;
        }
      },
    });
    expect(await harness.run()).toBe(EXIT_FAILED);
    expect(harness.store.stamps.size).toBe(0);
    expect(harness.output.join("")).toContain("tree changed during the run");
  });

  it("writes no stamp when the working tree became dirty during the run", async () => {
    const runner = createFakeRunner();
    const harness = createHarness(
      {},
      {
        ...runner,
        run: async (command, signal) => {
          const outcome = await runner.run(command, signal);
          if (command.name === "e2e") {
            harness.repository.dirty = ["generated/leftover.txt"];
          }
          return outcome;
        },
      },
    );
    expect(await harness.run()).toBe(EXIT_FAILED);
    expect(harness.store.stamps.size).toBe(0);
    expect(harness.output.join("")).toContain("generated/leftover.txt");
  });
});

interface ControlledHarness extends Harness {
  readonly controlled: ControlledRunner;
}

interface ControlledRun {
  readonly harness: ControlledHarness;
  readonly result: Promise<number>;
}

async function startControlled(): Promise<ControlledRun> {
  const controlled = createControlledRunner();
  const base = createHarness({}, controlled);
  const harness: ControlledHarness = { ...base, controlled };
  const result = base.run();
  await controlled.whenStarted("verify", "e2e", "e2e:visual");
  return { harness, result };
}

/** The line of the summary for a command, for example `STOP  e2e   12.0s`. */
function summaryLine(summary: string, status: string, name: string): string | undefined {
  return summary.split("\n").find((line) => line.startsWith(`${status}  ${name}`));
}

function summaryOf(harness: Harness): string {
  const text = harness.output.join("");
  return text.slice(text.indexOf("gate summary"));
}

describe("the commands run at the same time", () => {
  it("starts verify, e2e and e2e:visual before any of them has ended", async () => {
    const { harness, result } = await startControlled();
    expect(harness.controlled.events).toEqual(["start:verify", "start:e2e", "start:e2e:visual"]);
    harness.controlled.finish("verify", 0);
    harness.controlled.finish("e2e", 0);
    harness.controlled.finish("e2e:visual", 0);
    expect(await result).toBe(0);
  });

  it("writes one block per command and the summary when all three passed", async () => {
    const { harness, result } = await startControlled();
    for (const name of ["verify", "e2e", "e2e:visual"]) {
      harness.controlled.finish(name, 0);
    }
    expect(await result).toBe(0);
    const text = harness.output.join("");
    for (const name of ["verify", "e2e", "e2e:visual"]) {
      expect(text).toContain(`[${name}] passed in`);
      expect(text).toContain(`[${name}] full output: .verify-gate/logs/`);
    }
    expect(summaryOf(harness)).toContain("gate: all 3 commands passed");
    expect(harness.store.stamps.has(TREE_A)).toBe(true);
  });

  it("refuses a dirty tree before it starts any command", async () => {
    const controlled = createControlledRunner();
    const harness = createHarness({ dirty: ["new-file.ts"] }, controlled);
    expect(await harness.run()).toBe(EXIT_REFUSED);
    expect(controlled.events).toEqual([]);
  });
});

describe("the first failure stops the others", () => {
  it.each([
    ["verify", ["e2e", "e2e:visual"]],
    ["e2e", ["verify", "e2e:visual"]],
    ["e2e:visual", ["verify", "e2e"]],
  ])("%s fails first: the others are stopped and no stamp is written", async (failing, others) => {
    const { harness, result } = await startControlled();
    harness.controlled.finish(failing, 1);
    expect(await result).toBe(EXIT_FAILED);
    expect(harness.controlled.running()).toEqual([]);
    expect(harness.controlled.events).toEqual([
      "start:verify",
      "start:e2e",
      "start:e2e:visual",
      `end:${failing}`,
      `stop:${others[0] ?? ""}`,
      `stop:${others[1] ?? ""}`,
    ]);
    const summary = summaryOf(harness);
    expect(summaryLine(summary, "FAIL", failing)).toMatch(/\d+\.\ds$/u);
    for (const other of others) {
      expect(summaryLine(summary, "STOP", other)).toMatch(/\d+\.\ds$/u);
    }
    expect(summary).not.toContain("PASS");
    expect(summary).toContain(`gate: 1 of 3 commands failed`);
    expect(summary).toContain(`Stopped: ${others.join(", ")}.`);
    expect(harness.store.stamps.size).toBe(0);
    expect(harness.output.join("")).toContain("no stamp written: a command failed");
  });

  it("a stopped command is shown as stopped, never as passed or failed, with its output so far in the log", async () => {
    const { harness, result } = await startControlled();
    harness.controlled.finish("verify", 1);
    await result;
    const text = harness.output.join("");
    expect(text).toContain("[e2e] STOPPED by the gate in");
    expect(text).toContain("[e2e] partial output of e2e");
    expect(text).toContain("[e2e:visual] STOPPED by the gate in");
    expect(text).not.toContain("[e2e] passed");
    expect(text).not.toContain("[e2e] FAILED");
    expect(text).toContain("[verify] FAILED (exit 1) in");
    const logs = [...harness.store.logs.entries()];
    expect(logs.find(([name]) => name.endsWith("-e2e-visual.log"))?.[1]).toBe(
      "partial output of e2e:visual\n",
    );
  });

  it("prints the summary after the stopped commands ended, with the duration until they ended", async () => {
    const { harness, result } = await startControlled();
    harness.controlled.finish("e2e", 2);
    await result;
    const text = harness.output.join("");
    expect(text.indexOf("[e2e:visual] STOPPED")).toBeLessThan(text.indexOf("gate summary"));
    expect(text.indexOf("[verify] STOPPED")).toBeLessThan(text.indexOf("gate summary"));
  });

  it("two commands that fail together are both failed and the third is stopped", async () => {
    const { harness, result } = await startControlled();
    harness.controlled.finish("e2e", 1);
    harness.controlled.finish("e2e:visual", 3);
    expect(await result).toBe(EXIT_FAILED);
    const summary = summaryOf(harness);
    expect(summary).toContain("FAIL  e2e ");
    expect(summary).toContain("FAIL  e2e:visual");
    expect(summary).toMatch(/STOP {2}verify/u);
    expect(summary).toContain("gate: 2 of 3 commands failed");
    expect(summary).toContain("Stopped: verify.");
    expect(harness.store.stamps.size).toBe(0);
  });

  it("a command that passed before the failure stays passed", async () => {
    const { harness, result } = await startControlled();
    harness.controlled.finish("verify", 0);
    harness.controlled.finish("e2e", 1);
    await result;
    const summary = summaryOf(harness);
    expect(summary).toMatch(/PASS {2}verify/u);
    expect(summary).toContain("Stopped: e2e:visual.");
    expect(harness.store.stamps.size).toBe(0);
  });

  it("an interrupt stops all three, writes no stamp and exits non-zero", async () => {
    const { harness, result } = await startControlled();
    harness.controller.abort();
    expect(await result).toBe(EXIT_FAILED);
    expect(harness.controlled.events.slice(3).sort()).toEqual([
      "stop:e2e",
      "stop:e2e:visual",
      "stop:verify",
    ]);
    const summary = summaryOf(harness);
    expect(summary).toMatch(/STOP {2}verify/u);
    expect(summary).toContain("gate: interrupted after");
    expect(summary).toContain("Stopped: verify, e2e, e2e:visual.");
    expect(harness.store.stamps.size).toBe(0);
    expect(harness.output.join("")).toContain("no stamp written: the run was interrupted");
  });

  it("an interrupt before the commands start stops them all and writes no stamp", async () => {
    const controlled = createControlledRunner();
    const harness = createHarness({}, controlled);
    harness.controller.abort();
    expect(await harness.run()).toBe(EXIT_FAILED);
    expect(controlled.running()).toEqual([]);
    expect(harness.store.stamps.size).toBe(0);
    expect(summaryOf(harness)).toContain("gate: interrupted after");
  });

  it("an interrupt after two commands passed gives the interrupt as the reason for the missing stamp", async () => {
    const runner = createControlledRunner();
    const harness = createHarness({}, runner);
    const result = harness.run();
    await runner.whenStarted("verify", "e2e", "e2e:visual");
    runner.finish("verify", 0);
    runner.finish("e2e", 0);
    harness.controller.abort();
    await result;
    expect(harness.output.join("")).toContain("no stamp written: the run was interrupted");
  });

  it("a command reported as stopped without a failure or an interrupt writes no stamp and says so", async () => {
    const harness = createHarness(
      {},
      {
        run: (command) =>
          Promise.resolve({
            exitCode: command.name === "e2e" ? 143 : 0,
            output: `output of ${command.name}\n`,
            stopped: command.name === "e2e",
          }),
      },
    );
    expect(await harness.run()).toBe(EXIT_FAILED);
    expect(harness.store.stamps.size).toBe(0);
    expect(harness.output.join("")).toContain("no stamp written: a command was stopped");
  });
});

describe("the stamp rule is unchanged", () => {
  it("a gate in which all three passed writes the stamp with the three commands", async () => {
    const { harness, result } = await startControlled();
    for (const name of ["e2e:visual", "verify", "e2e"]) {
      harness.controlled.finish(name, 0);
    }
    expect(await result).toBe(0);
    const verdict = evaluateStamp(harness.store.stamps.get(TREE_A) ?? "", TREE_A);
    expect(verdict.kind).toBe("valid");
    if (verdict.kind === "valid") {
      expect(verdict.stamp.commands.map((command) => command.name)).toEqual([
        "verify",
        "e2e",
        "e2e:visual",
      ]);
    }
  });

  it("all three passing but the tree changed during the run writes no stamp", async () => {
    const controlled = createControlledRunner();
    const harness = createHarness({}, controlled);
    const result = harness.run();
    await controlled.whenStarted("verify", "e2e", "e2e:visual");
    harness.repository.dirty = ["generated/leftover.txt"];
    for (const name of ["verify", "e2e", "e2e:visual"]) {
      controlled.finish(name, 0);
    }
    expect(await result).toBe(EXIT_FAILED);
    expect(harness.store.stamps.size).toBe(0);
  });
});

describe("the visual run can be stopped by name", () => {
  it("gives the visual run a container name of its own and removes that container on a stop", async () => {
    const { harness, result } = await startControlled();
    for (const name of ["verify", "e2e", "e2e:visual"]) {
      harness.controlled.finish(name, 0);
    }
    await result;
    const visual = harness.controlled.commands.find((command) => command.name === "e2e:visual");
    expect(visual?.environment).toEqual({ E2E_VISUAL_CONTAINER_NAME: "openresus-visual-run-7" });
    expect(visual?.stopCleanup).toEqual(["docker", "rm", "--force", "openresus-visual-run-7"]);
    const others = harness.controlled.commands.filter((command) => command.name !== "e2e:visual");
    expect(others.every((command) => command.stopCleanup === undefined)).toBe(true);
  });
});
