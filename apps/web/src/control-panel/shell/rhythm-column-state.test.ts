import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { createRhythmColumnState } from "./rhythm-column-state.js";

describe("rhythm column state (MX-30, MX-32)", () => {
  it("MX-30 MX-32 starts with both disclosures collapsed", () => {
    createRoot((dispose) => {
      const state = createRhythmColumnState();

      expect(state.rhythmsOpen()).toBe(false);
      expect(state.advancedOpen()).toBe(false);
      dispose();
    });
  });

  it("MX-30 MX-32 keeps the two choices apart", () => {
    createRoot((dispose) => {
      const state = createRhythmColumnState();

      state.setRhythmsOpen(true);
      expect(state.rhythmsOpen()).toBe(true);
      expect(state.advancedOpen()).toBe(false);
      state.setAdvancedOpen(true);
      state.setRhythmsOpen(false);
      expect(state.rhythmsOpen()).toBe(false);
      expect(state.advancedOpen()).toBe(true);
      dispose();
    });
  });
});
