import { describe, expect, it } from "vitest";

import { ScenarioIdSchema } from "@openresus/protocol";
import { BUILTIN_SCENARIOS } from "@openresus/scenario-engine";

import { ScenarioError } from "./scenario-error.js";
import { createScenarioService } from "./scenario-service.js";

describe("createScenarioService (SR-07)", () => {
  const service = createScenarioService();

  it("SR-07 lists every built-in scenario in file order", () => {
    expect(service.list("cs").map((item) => item.id)).toEqual(
      BUILTIN_SCENARIOS.map((scenario) => scenario.id),
    );
  });

  it("SR-07 returns one scenario localised, and an unknown one is a ScenarioError NOT_FOUND", () => {
    expect(service.get(ScenarioIdSchema.parse("traumatic-arrest"), "cs")).toMatchObject({
      id: "traumatic-arrest",
      transitionMode: "ask",
    });
    expect(() => service.get(ScenarioIdSchema.parse("no-such-scenario"), "cs")).toThrow(
      ScenarioError,
    );
  });

  it("SR-07 serves the scenarios it is given, so a test needs no built-in file", () => {
    expect(createScenarioService([]).list("en")).toEqual([]);
  });
});
