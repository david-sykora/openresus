import { describe, expect, it } from "vitest";

import { physiologyJson } from "./fixtures.test-support.js";
import { findMissingLabelKeys } from "./label-keys.js";
import { createMemorySystem } from "./memory-system.test-support.js";

const EN = "packages/i18n/locales/en/physiology.json";
const CS = "packages/i18n/locales/cs/physiology.json";

describe("findMissingLabelKeys", () => {
  it("accepts keys that exist in every locale", () => {
    const system = createMemorySystem({ [EN]: physiologyJson(), [CS]: physiologyJson() });

    expect(
      findMissingLabelKeys(system, ["physiology.rhythm.sinus", "physiology.preset.normal"]),
    ).toEqual([]);
  });

  it("reports a key that is missing in one locale only", () => {
    const system = createMemorySystem({
      [EN]: physiologyJson({ extra: "Extra" }),
      [CS]: physiologyJson(),
    });

    expect(findMissingLabelKeys(system, ["physiology.rhythm.extra"])).toEqual([
      `${CS}: no message for label key 'physiology.rhythm.extra'`,
    ]);
  });

  it("reports an unknown key, a group instead of a message, an empty message and an inherited name", () => {
    const system = createMemorySystem({ [EN]: physiologyJson({ empty: "" }) });

    expect(
      findMissingLabelKeys(system, [
        "physiology.rhythm.unknown",
        "physiology.rhythm",
        "physiology.rhythm.empty",
        "physiology.rhythm.constructor",
        "physiology.rhythm.sinus.deeper",
      ]),
    ).toHaveLength(5);
  });

  it("reports a locale without the physiology file", () => {
    const system = createMemorySystem({
      [EN]: physiologyJson(),
      "packages/i18n/locales/cs/common.json": "{}",
    });

    expect(findMissingLabelKeys(system, ["physiology.rhythm.sinus"])).toEqual([
      `${CS}: missing (needed for the label keys of the catalogue)`,
    ]);
  });

  it("reports malformed JSON and a JSON file that is not an object", () => {
    const system = createMemorySystem({ [EN]: "{ not json", [CS]: "[1, 2]" });

    expect(findMissingLabelKeys(system, ["physiology.rhythm.sinus"])).toEqual([
      `${CS}: not a JSON object`,
      `${EN}: not a JSON object`,
    ]);
  });

  it("reports a repository without locales", () => {
    expect(findMissingLabelKeys(createMemorySystem({}), ["physiology.rhythm.sinus"])).toEqual([
      "packages/i18n/locales: no locales found",
    ]);
  });
});
