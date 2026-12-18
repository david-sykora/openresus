import { describe, expect, it } from "vitest";

import { viewOf } from "../monitoring/fixtures.test-support.js";
import { keyActsInMode, keyChangesMode } from "./mode-keys.js";

describe("keys with a function", () => {
  it.each([
    ["press.on", "monitoring", true],
    ["press.on", "pacer", true],
    ["press.aed", "monitoring", true],
    ["press.aed", "aed", false],
    ["press.analyse", "manual", true],
    ["press.analyse", "aed", false],
    ["press.manual", "aed", true],
    ["press.charge", "pacer", true],
    ["press.charge", "monitoring", true],
    ["press.pacer", "pacer", true],
    ["press.pacer", "monitoring", true],
    ["release.monitor", "manual", true],
    ["release.monitor", "monitoring", false],
    ["press.shock", "monitoring", false],
    ["press.shock", "aed", false],
    ["press.browser", "monitoring", false],
  ] as const)("C3-CTL-032 %s in %s mode acts: %s", (type, mode, acts) => {
    expect(keyActsInMode(type, viewOf(mode))).toBe(acts);
  });

  it("C3-CTL-032 lets only On/Off act without changing the mode", () => {
    expect(keyChangesMode("press.on", "monitoring")).toBe(false);
    expect(keyChangesMode("press.pacer", "aed")).toBe(true);
    expect(keyChangesMode("press.aed", "aed")).toBe(false);
  });
});

describe("the keys of manual mode", () => {
  it.each([
    ["press.manual", { phase: "idle", jogOnEnergy: false }, true],
    ["press.manual", { phase: "idle", jogOnEnergy: true }, false],
    ["press.manual", { phase: "charging", jogOnEnergy: false }, false],
    ["press.manual", { phase: "entering", jogOnEnergy: false }, false],
    ["press.charge", { phase: "idle", cableConnected: true }, true],
    ["press.charge", { phase: "idle", cableConnected: false }, false],
    ["press.charge", { phase: "ready", cableConnected: true }, false],
    ["press.shock", { phase: "ready" }, true],
    ["press.shock", { phase: "shockHold" }, false],
    ["press.shock", { phase: "idle" }, false],
    ["press.shock", { phase: "charging" }, false],
  ] as const)(
    "C3-CTL-048 C3-CTL-049 C3-CTL-050 UI31 OQ-783 %s in manual mode with %j acts: %s",
    (type, therapy, acts) => {
      expect(keyActsInMode(type, viewOf("manual", {}, undefined, {}, therapy))).toBe(acts);
    },
  );

  it("C3-CTL-048 C3-CTL-049 C3-CTL-050 UI36 Manual, Charge and Shock in manual mode act without changing the mode", () => {
    for (const type of ["press.manual", "press.charge", "press.shock"]) {
      expect(keyChangesMode(type, "manual"), type).toBe(false);
    }
  });

  it("C3-CTL-048 C3-CTL-049 UI36 Manual and Charge in AED and pacer mode select manual mode", () => {
    for (const mode of ["aed", "pacer", "monitoring"] as const) {
      expect(keyChangesMode("press.manual", mode), mode).toBe(true);
      expect(keyChangesMode("press.charge", mode), mode).toBe(true);
    }
  });
});
