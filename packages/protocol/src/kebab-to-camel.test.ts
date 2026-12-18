import { describe, expect, it } from "vitest";

import { kebabToCamel } from "./kebab-to-camel.js";

describe("kebabToCamel", () => {
  it.each([
    ["adrenaline", "adrenaline"],
    ["sodium-bicarbonate", "sodiumBicarbonate"],
    ["supraglottic-airway", "supraglotticAirway"],
    ["amiodarone-300", "amiodarone300"],
    ["spo2-measured", "spo2Measured"],
    ["a-b-c", "aBC"],
  ])("turns %s into %s", (kebab, camel) => {
    expect(kebabToCamel(kebab)).toBe(camel);
  });
});
