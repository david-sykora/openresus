import { describe, expect, it } from "vitest";

import { impedanceReadingOf, isShockRefused } from "./impedance.js";

const PLUGGED = { therapyCable: true, padsOn: true } as const;

describe("MonitorD3 contact impedance", () => {
  it.each([
    [25, 0, "green"],
    [80, 0, "green"],
    [149, 0, "green"],
    [150, 1, "amber"],
    [200, 1, "amber"],
    [300, 1, "amber"],
  ] as const)(
    "D3-MAN-052 D3-SET-460 %i ohm lights circle %i in %s with the value",
    (ohm, circle, colour) => {
      expect(impedanceReadingOf({ ...PLUGGED, ohm })).toEqual({ circle, colour, ohm });
    },
  );

  it.each([301, 350, 400])(
    "D3-MAN-052 D3-SET-460 %i ohm lights the third circle in red with ---",
    (ohm) => {
      expect(impedanceReadingOf({ ...PLUGGED, ohm })).toEqual({
        circle: 2,
        colour: "red",
        ohm: undefined,
      });
    },
  );

  it("D3-MAN-053 the cable plugged in and the pads off show the red third circle and --- in red", () => {
    expect(impedanceReadingOf({ therapyCable: true, padsOn: false, ohm: 80 })).toEqual({
      circle: 2,
      colour: "red",
      ohm: undefined,
    });
  });

  it("D3-MAN-053 the cable unplugged shows all circles white and --- in white, whatever the pads", () => {
    for (const padsOn of [true, false]) {
      expect(impedanceReadingOf({ therapyCable: false, padsOn, ohm: 80 })).toEqual({
        circle: undefined,
        colour: "white",
        ohm: undefined,
      });
    }
  });

  it.each([
    [25, true, false],
    [300, true, false],
    [301, true, true],
    [400, true, true],
    [80, false, true],
    [301, false, true],
  ] as const)(
    "D3-MAN-045 D3-MAN-055 %i ohm with the pads on=%s refuses the shock: %s",
    (ohm, padsOn, refused) => {
      expect(isShockRefused({ padsOn, ohm })).toBe(refused);
    },
  );
});
