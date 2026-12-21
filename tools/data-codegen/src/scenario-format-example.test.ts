import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { ScenarioFileSchema } from "@openresus/scenario-engine/authoring";

import { schemaPaths, valuePaths } from "./scenario-format-paths.test-support.js";
import { schemaNodeOf } from "./scenario-format-schema.js";

const repositoryRoot = execFileSync("git", ["rev-parse", "--show-toplevel"])
  .toString("utf8")
  .trim();

const FULL: unknown = parse(
  readFileSync(join(repositoryRoot, "docs/scenarios/examples/full.yaml"), "utf8"),
);
const NODE = schemaNodeOf(ScenarioFileSchema);

describe("the field paths of a scenario file", () => {
  it("SI-20 lists the fields of every kind of transition and matcher by the member they belong to", () => {
    const paths = schemaPaths(NODE);

    expect(paths).toContain("phases[].transitions[]{source=monitor}.condition");
    expect(paths).toContain(
      "phases[].transitions[]{source=monitor}.condition{type=defibrillate}.minEnergyJPerKg",
    );
    expect(paths).toContain("phases[].transitions[]{source=task}.condition.needs");
    expect(paths).toContain("extraTasks[].tasks[].auto{type=analysisStarted}.type");
    expect(paths).toContain("phases[].patient.pacedVitals.spo2");
  });

  it("SI-20 full.yaml uses every field path of the schema at least once", () => {
    const used = valuePaths(FULL, NODE);

    expect(schemaPaths(NODE).filter((path) => !used.has(path))).toEqual([]);
  });

  it("SI-20 full.yaml parses with the schema", () => {
    expect(ScenarioFileSchema.safeParse(FULL).success).toBe(true);
  });

  it("SI-20 the walk names the path that a file leaves out", () => {
    const file = ScenarioFileSchema.parse(FULL);
    const withoutNeeds = {
      ...file,
      phases: file.phases.map((phase) => ({
        ...phase,
        transitions: phase.transitions.map((transition) =>
          transition.source === "task"
            ? { ...transition, condition: { tasks: transition.condition.tasks } }
            : transition,
        ),
      })),
    };
    const used = valuePaths(withoutNeeds, NODE);

    expect(schemaPaths(NODE).filter((path) => !used.has(path))).toEqual([
      "phases[].transitions[]{source=task}.condition.needs",
    ]);
  });
});
