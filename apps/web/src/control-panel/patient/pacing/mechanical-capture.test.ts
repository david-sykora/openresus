import { describe, expect, it } from "vitest";

import { GeneratorIdSchema } from "@openresus/protocol";

import { canCaptureMechanically } from "./mechanical-capture.js";
import { snapshotOf } from "./pacing.test-support.js";

/** The rhythm of a snapshot with a generator and a category. */
function rhythm(
  id: string,
  category: "perfusing" | "nonPerfusing",
): ReturnType<typeof snapshotOf>["rhythm"] {
  return snapshotOf({
    rhythm: { category, generator: { id: GeneratorIdSchema.parse(id), params: {} } },
  }).rhythm;
}

describe("canCaptureMechanically", () => {
  it.each(["fibrillation", "polymorphic-vt", "ventricular"])(
    "PM-03 is false for the arrest rhythm of the generator %s",
    (id) => {
      expect(canCaptureMechanically(rhythm(id, "nonPerfusing"))).toBe(false);
    },
  );

  it.each([
    ["asystole", "nonPerfusing"],
    ["sinus", "nonPerfusing"],
    ["sinus", "perfusing"],
    ["ventricular", "perfusing"],
  ] as const)("PM-03 is true for the generator %s of a %s rhythm", (id, category) => {
    expect(canCaptureMechanically(rhythm(id, category))).toBe(true);
  });

  it("is true before the first snapshot", () => {
    expect(canCaptureMechanically(undefined)).toBe(true);
  });
});
