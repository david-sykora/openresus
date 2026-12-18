import { describe, expect, it } from "vitest";

import { startMachine } from "../machine/harness.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { CHANNEL_AREAS, TILE_X } from "./layout.js";
import { STEADY_MONITORING } from "./monitoring.test-support.js";
import { outlineShape } from "./outline-rects.js";
import { patientWith } from "./patient.test-support.js";
import { deriveVitalAreas, stackAreas } from "./vital-areas.js";

import type { PlacedArea } from "./vital-areas.js";

function placedFor(attached: boolean): readonly PlacedArea[] {
  const { settings } = startMachine().actor.getSnapshot().context;
  return stackAreas(
    deriveVitalAreas({
      patient: patientWith({ attachments: { co2Line: attached } }),
      setup: factoryProfile,
      settings,
      spo2Ready: true,
      monitoring: STEADY_MONITORING,
      nowMs: 0,
      nibp: undefined,
    }),
  );
}

describe("outlineShape", () => {
  it("L15-SCR-054 outlines the three channels at their fixed rectangles", () => {
    const placed = placedFor(false);
    expect(outlineShape("channel1", placed)).toEqual({
      rect: CHANNEL_AREAS.channel1,
      dashed: false,
    });
    expect(outlineShape("channel2", placed)?.rect).toEqual(CHANNEL_AREAS.channel2);
    expect(outlineShape("channel3", placed)?.rect).toEqual(CHANNEL_AREAS.channel3);
  });

  it("L15-SCR-054 outlines the wireless tile", () => {
    const shape = outlineShape("wireless", placedFor(false));
    expect(shape?.rect.x).toBe(TILE_X.wireless);
    expect(shape?.dashed).toBe(false);
  });

  it("L15-SCR-054 outlines a visible vital area where it stands", () => {
    const placed = placedFor(true);
    const co2 = placed.find((entry) => entry.area.id === "co2");
    expect(outlineShape("co2", placed)).toEqual({
      rect: { x: 0, y: co2?.top, width: 124, height: co2?.height },
      dashed: false,
    });
  });

  it("L15-SCR-087 outlines a hidden vital area dashed in its reference place", () => {
    const shape = outlineShape("co2", placedFor(false));
    expect(shape?.dashed).toBe(true);
    expect(shape?.rect.y).toBe(133);
    expect(shape?.rect.height).toBe(58);
  });

  it("L15-SCR-087 outlines the temperature area as P2 when it takes the place of P2", () => {
    const { settings } = startMachine().actor.getSnapshot().context;
    const placed = stackAreas(
      deriveVitalAreas({
        patient: patientWith({ attachments: { tempProbe: true } }),
        setup: factoryProfile,
        settings,
        spo2Ready: true,
        monitoring: STEADY_MONITORING,
        nowMs: 0,
        nibp: undefined,
      }),
    );
    expect(outlineShape("p2", placed)?.dashed).toBe(false);
  });

  it("L15-SCR-054 draws nothing for the time and the battery (OQ-244)", () => {
    expect(outlineShape("time", placedFor(false))).toBeUndefined();
    expect(outlineShape("battery", placedFor(false))).toBeUndefined();
  });
});
