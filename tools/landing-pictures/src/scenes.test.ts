import { describe, expect, it } from "vitest";

import { DeviceIdSchema } from "@openresus/protocol";
import { findBuiltinScenario, unsupportedActions } from "@openresus/scenario-engine";

import { LandingPicturesError } from "./landing-pictures-error.js";
import {
  DEVICE_SCENARIO_ID,
  PRE_JOIN_MODELS,
  RUN_SCENARIO_ID,
  SETUP_SCENARIO_ID,
  modelsLockedOutOf,
} from "./scenes.js";

describe("the scenarios of the pictures", () => {
  it("NT-13 every monitor model can run the scenario of the setup picture, so no row of the picker is disabled and no refusal hint shows", () => {
    const scenario = findBuiltinScenario(SETUP_SCENARIO_ID);
    expect(scenario?.id).toBe(SETUP_SCENARIO_ID);
    expect(DeviceIdSchema.options).toHaveLength(5);
    for (const deviceId of DeviceIdSchema.options) {
      expect({
        deviceId,
        unsupported:
          scenario === undefined ? ["missing"] : unsupportedActions(scenario, [deviceId]),
      }).toEqual({ deviceId, unsupported: [] });
    }
  });

  it("the device pictures show the first phase of post-rosc-adult and the run is als-adult", () => {
    expect(DEVICE_SCENARIO_ID).toBe("post-rosc-adult");
    expect(RUN_SCENARIO_ID).toBe("als-adult");
  });

  it("the models that join before the scenario are derived from it: MonitorD3 and MonitorG1, the others can run the scenario of the device pictures", () => {
    expect(PRE_JOIN_MODELS).toEqual(["monitor-d3", "monitor-g1"]);
    expect(modelsLockedOutOf(DEVICE_SCENARIO_ID)).toEqual(PRE_JOIN_MODELS);
    const scenario = findBuiltinScenario(DEVICE_SCENARIO_ID);
    expect(scenario).toBeDefined();
    for (const deviceId of ["monitor-l15", "monitor-c3", "monitor-b8"] as const) {
      expect({
        deviceId,
        unsupported:
          scenario === undefined ? ["missing"] : unsupportedActions(scenario, [deviceId]),
      }).toEqual({ deviceId, unsupported: [] });
    }
  });

  it("a scenario every model can run locks none, and an unknown scenario id is an error", () => {
    expect(modelsLockedOutOf(SETUP_SCENARIO_ID)).toEqual([]);
    expect(() => modelsLockedOutOf("no-such-scenario")).toThrow(LandingPicturesError);
  });
});
