import { describe, expect, it } from "vitest";

import { runCli } from "./cli.js";
import { fixtureFiles, identityFormat, scenarioYaml } from "./fixtures.test-support.js";
import { createMemorySystem } from "./memory-system.test-support.js";
import { SCENARIOS_DIR, SCENARIOS_OUTPUT, planScenarios } from "./scenarios.js";

const REFERENCES = { rhythmIds: ["sinus", "asystole"], vitalNames: ["spo2", "hr"] };
const FILE = `${SCENARIOS_DIR}/test-scenario.yaml`;

/** A scenario whose second phase no transition leads to (a warning, not an error). */
const UNREACHABLE = scenarioYaml("test-scenario", "sinus", "      []\n");

async function planFor(files: Record<string, string>): ReturnType<typeof planScenarios> {
  return planScenarios(createMemorySystem(files), identityFormat, REFERENCES);
}

async function problemsFor(files: Record<string, string>): Promise<readonly string[]> {
  const plan = await planFor(files);
  return plan.kind === "problems" ? plan.problems : [];
}

describe("planScenarios", () => {
  it("renders the generated module from valid files, in file name order", async () => {
    const plan = await planFor({
      [`${SCENARIOS_DIR}/b-second.yaml`]: scenarioYaml("second-scenario"),
      [`${SCENARIOS_DIR}/a-first.yaml`]: scenarioYaml("first-scenario"),
    });

    expect(plan.kind).toBe("ready");
    if (plan.kind === "ready") {
      expect(plan.file.path).toBe(SCENARIOS_OUTPUT);
      expect(plan.scenarioCount).toBe(2);
      expect(plan.warnings).toEqual([]);
      expect(plan.file.source.indexOf("first-scenario")).toBeLessThan(
        plan.file.source.indexOf("second-scenario"),
      );
      expect(plan.file.source).toContain("export const BUILTIN_SCENARIOS = freezeScenarios(");
      expect(plan.file.source).toContain("Do not edit; run `pnpm data:gen`.");
    }
  });

  it("writes the validated scenario with its defaults applied", async () => {
    const plan = await planFor({ [FILE]: scenarioYaml() });

    expect(plan.kind === "ready" ? plan.file.source : "").toContain('"transitionMode":"auto"');
  });

  it("ignores files that are not YAML", async () => {
    const plan = await planFor({ [FILE]: scenarioYaml(), [`${SCENARIOS_DIR}/README.md`]: "# x" });

    expect(plan.kind === "ready" ? plan.scenarioCount : 0).toBe(1);
  });

  it("reports a folder without scenario files", async () => {
    expect(await problemsFor({ [`${SCENARIOS_DIR}/README.md`]: "# x" })).toEqual([
      "scenarios: no .yaml files found",
    ]);
    expect(await problemsFor({})).toEqual(["scenarios: no .yaml files found"]);
  });

  it("reports YAML that cannot be read, with the file", async () => {
    const problems = await problemsFor({ [FILE]: "id: [unclosed\n" });

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^scenarios\/test-scenario\.yaml: invalid YAML: /u);
  });

  it("reports a key used twice in a file", async () => {
    const problems = await problemsFor({ [FILE]: `${scenarioYaml()}version: 2\n` });

    expect(problems[0]).toMatch(/invalid YAML/u);
  });

  it("reports a schema error with its code and path", async () => {
    const problems = await problemsFor({
      [FILE]: scenarioYaml().replace("estimatedMinutes: 5", "estimatedMinutes: 500"),
    });

    expect(problems).toEqual([
      "scenarios/test-scenario.yaml: schema at estimatedMinutes (zodCode=too_big)",
    ]);
  });

  it("reports an unknown rhythm against the rhythm ids it is given", async () => {
    expect(await problemsFor({ [FILE]: scenarioYaml("test-scenario", "no-such-rhythm") })).toEqual([
      "scenarios/test-scenario.yaml: unknownRhythm at phases.0.patient.rhythmId (rhythmId=no-such-rhythm)",
      "scenarios/test-scenario.yaml: unknownRhythm at phases.1.patient.rhythmId (rhythmId=no-such-rhythm)",
    ]);
  });

  it("reports an unknown vital of a patient condition against the vital names", async () => {
    const transition =
      "      - source: patient\\n        to: second\\n        label: { en: Next }\\n        condition: { vital: lactate, below: 2, forMs: 0 }\\n".replaceAll(
        "\\n",
        "\n",
      );
    const problems = await problemsFor({
      [FILE]: scenarioYaml("test-scenario", "sinus", transition),
    });

    expect(problems).toEqual([
      "scenarios/test-scenario.yaml: unknownVital at phases.0.transitions.0.condition.vital (vital=lactate)",
    ]);
  });

  it("reports a transition back to an earlier phase", async () => {
    const files = {
      [FILE]: scenarioYaml().replace(
        "    tasks: []\n    transitions: []\nextraTasks",
        "    tasks: []\n    transitions:\n      - source: instructor\n        to: first\n        label: { en: Back }\nextraTasks",
      ),
    };

    expect(await problemsFor(files)).toEqual([
      "scenarios/test-scenario.yaml: backwardTransition at phases.1.transitions.0.to (to=first, from=second)",
    ]);
  });

  it("reports a scenario id used in two files", async () => {
    expect(
      await problemsFor({
        [`${SCENARIOS_DIR}/a.yaml`]: scenarioYaml("same-id"),
        [`${SCENARIOS_DIR}/b.yaml`]: scenarioYaml("same-id"),
      }),
    ).toEqual(["duplicate scenario id 'same-id'"]);
  });

  it("reports the problems of every file, not only the first", async () => {
    const problems = await problemsFor({
      [`${SCENARIOS_DIR}/a.yaml`]: "- not a map\n",
      [`${SCENARIOS_DIR}/b.yaml`]: scenarioYaml("b-scenario", "missing"),
    });

    expect(problems.length).toBeGreaterThanOrEqual(2);
    expect(problems[0]).toContain("scenarios/a.yaml: schema");
    expect(problems.some((problem) => problem.startsWith("scenarios/b.yaml: unknownRhythm"))).toBe(
      true,
    );
  });

  it("prints a warning but still generates the module", async () => {
    const plan = await planFor({ [FILE]: UNREACHABLE });

    expect(plan.kind).toBe("ready");
    if (plan.kind === "ready") {
      expect(plan.warnings).toEqual([
        "scenarios/test-scenario.yaml: unreachablePhase at phases.1 (id=second)",
      ]);
    }
  });
});

/** The exit code and the lines the command printed. */
interface CliRun {
  readonly code: number;
  readonly output: readonly string[];
}

describe("runCli with scenarios", () => {
  async function run(command: string, files: Record<string, string>): Promise<CliRun> {
    const output: string[] = [];
    const code = await runCli({
      args: [command],
      system: createMemorySystem(files),
      format: identityFormat,
      formatMarkdown: identityFormat,
      writeOut: (line) => {
        output.push(line);
      },
    });
    return { code, output };
  }

  it("gen fails on a broken scenario file and writes nothing", async () => {
    const system = createMemorySystem({ ...fixtureFiles(), [FILE]: "title: [broken\n" });
    const output: string[] = [];
    const code = await runCli({
      args: ["gen"],
      system,
      format: identityFormat,
      formatMarkdown: identityFormat,
      writeOut: (line) => {
        output.push(line);
      },
    });

    expect(code).toBe(1);
    expect(output.at(-1)).toBe("data-codegen: 1 problem(s)");
    expect(output[0]).toContain("scenarios/test-scenario.yaml: invalid YAML");
    expect(system.files.has(SCENARIOS_OUTPUT)).toBe(false);
  });

  it("check fails on an invalid scenario even when the generated modules exist", async () => {
    const files = { ...fixtureFiles(), [FILE]: scenarioYaml("test-scenario", "ghost") };

    const result = await run("check", files);

    expect(result.code).toBe(1);
    expect(result.output[0]).toContain("unknownRhythm");
  });

  it("check fails when the generated scenario module is stale or missing", async () => {
    const gen = createMemorySystem(fixtureFiles());
    await runCli({
      args: ["gen"],
      system: gen,
      format: identityFormat,
      formatMarkdown: identityFormat,
      writeOut: () => undefined,
    });
    const files = Object.fromEntries(gen.files);

    expect((await run("check", files)).code).toBe(0);
    const stale = await run("check", { ...files, [SCENARIOS_OUTPUT]: "// edited\n" });
    const missing = await run(
      "check",
      Object.fromEntries(Object.entries(files).filter(([path]) => path !== SCENARIOS_OUTPUT)),
    );

    expect(stale.output[0]).toBe(`data-codegen: ${SCENARIOS_OUTPUT}: stale; run \`pnpm data:gen\``);
    expect(missing.output[0]).toBe(
      `data-codegen: ${SCENARIOS_OUTPUT}: missing; run \`pnpm data:gen\``,
    );
  });

  it("check fails when a scenario changed and the module was not regenerated", async () => {
    const gen = createMemorySystem(fixtureFiles());
    await runCli({
      args: ["gen"],
      system: gen,
      format: identityFormat,
      formatMarkdown: identityFormat,
      writeOut: () => undefined,
    });
    const changed = { ...Object.fromEntries(gen.files), [FILE]: scenarioYaml("renamed-scenario") };

    const result = await run("check", changed);

    expect(result.code).toBe(1);
    expect(result.output[0]).toContain(`${SCENARIOS_OUTPUT}: stale`);
  });

  it("prints the warnings of the scenarios in gen and check, with exit code 0", async () => {
    const withWarning = { ...fixtureFiles(), [FILE]: UNREACHABLE };

    const gen = await run("gen", withWarning);
    const generated = await (async (): Promise<Record<string, string>> => {
      const system = createMemorySystem(withWarning);
      await runCli({
        args: ["gen"],
        system,
        format: identityFormat,
        formatMarkdown: identityFormat,
        writeOut: () => undefined,
      });
      return Object.fromEntries(system.files);
    })();
    const check = await run("check", generated);

    expect(gen.code).toBe(0);
    expect(gen.output[0]).toBe(
      "data-codegen: warning: scenarios/test-scenario.yaml: unreachablePhase at phases.1 (id=second)",
    );
    expect(check.code).toBe(0);
    expect(check.output[0]).toContain("data-codegen: warning: ");
    expect(check.output.at(-1)).toBe(
      "data-codegen: clean (1 rhythm(s), 1 preset(s), 1 scenario(s))",
    );
  });

  it("does not look at the scenarios when the catalogue itself is invalid", async () => {
    const files = {
      ...fixtureFiles(),
      "packages/physiology/data/rhythms/sinus.yaml": "- id: Bad_Id\n",
    };

    const result = await run("gen", files);

    expect(result.code).toBe(1);
    expect(result.output.some((line) => line.includes("scenarios/"))).toBe(false);
  });
});
