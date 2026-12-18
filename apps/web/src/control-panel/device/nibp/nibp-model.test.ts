import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { MonitorL15NibpStatusSchema } from "@openresus/protocol";

import { statusViewOf } from "../status-view.test-support.js";
import {
  DEFAULT_FAIL_NOW_KIND,
  NO_FAILURE_VALUE,
  armOptions,
  armValueOf,
  failNowOptions,
  nibpKindLabel,
  nibpLines,
  parseArmValue,
  parseFailNowValue,
  preselectedFailNowKind,
} from "./nibp-model.js";

const cs = createTranslator({ locale: "cs", catalogues }).t;
const en = createTranslator({ locale: "en", catalogues }).t;

describe("nibp model", () => {
  it("NX-01 lists No and the five kinds in the order of the protocol, in Czech", () => {
    expect(armOptions(cs).map((option) => option.label)).toEqual([
      "Ne",
      "Slabý pulz",
      "Pohyb",
      "Časový limit",
      "Přetlak",
      "Únik vzduchu",
    ]);
    expect(armOptions(cs).map((option) => option.value)).toEqual([
      NO_FAILURE_VALUE,
      "weakPulse",
      "motion",
      "timeOut",
      "overpressure",
      "airLeak",
    ]);
  });

  it("translates every kind in English and leaves No out of the dialog options", () => {
    expect(failNowOptions(en).map((option) => option.label)).toEqual([
      "Weak pulse",
      "Motion",
      "Time out",
      "Overpressure",
      "Air leak",
    ]);
    expect(nibpKindLabel(en, "airLeak")).toBe("Air leak");
  });

  it("NX-01 reads the select values: No is null, a kind is itself, anything else is nothing", () => {
    expect(parseArmValue("none")).toBeNull();
    expect(parseArmValue("motion")).toBe("motion");
    expect(parseArmValue("")).toBeUndefined();
    expect(parseArmValue("fastLeak")).toBeUndefined();
    expect(parseFailNowValue("timeOut")).toBe("timeOut");
    expect(parseFailNowValue("none")).toBeUndefined();
  });

  it("NX-01 shows the armed kind, else No", () => {
    expect(armValueOf("overpressure")).toBe("overpressure");
    expect(armValueOf(undefined)).toBe(NO_FAILURE_VALUE);
  });

  it("NX-01 preselects the armed kind in the dialog, else Weak pulse", () => {
    expect(preselectedFailNowKind("motion")).toBe("motion");
    expect(preselectedFailNowKind(undefined)).toBe(DEFAULT_FAIL_NOW_KIND);
    expect(DEFAULT_FAIL_NOW_KIND).toBe("weakPulse");
  });

  it("NX-01 reads the measurement and the interval from the NIBP status", () => {
    expect(
      nibpLines(MonitorL15NibpStatusSchema.parse({ measuring: true, intervalMin: 5 })),
    ).toEqual({ measuring: true, intervalMin: 5 });
    expect(
      nibpLines(MonitorL15NibpStatusSchema.parse({ measuring: false, intervalMin: null })),
    ).toEqual({ measuring: false, intervalMin: undefined });
    expect(nibpLines(undefined)).toEqual({ measuring: false, intervalMin: undefined });
  });

  it("reads the same lines from the NIBP part of any model's status view", () => {
    expect(nibpLines({ measuring: true, intervalMin: 1 })).toEqual({
      measuring: true,
      intervalMin: 1,
    });
    expect(nibpLines(statusViewOf({ nibp: { measuring: true, intervalMin: 15 } }).nibp)).toEqual({
      measuring: true,
      intervalMin: 15,
    });
    expect(nibpLines(statusViewOf().nibp)).toEqual({ measuring: false, intervalMin: undefined });
  });
});

describe("the NIBP lines of MonitorC3", () => {
  it.each([1, 2, 3, 5, 10, 15, 30, 60])(
    "CC-08 reports the interval %i min of MonitorC3",
    (minutes) => {
      expect(nibpLines({ measuring: false, intervalMin: minutes })).toEqual({
        measuring: false,
        intervalMin: minutes,
      });
    },
  );

  it("CC-08 reports no interval while it is Off and the measurement that runs", () => {
    expect(nibpLines({ measuring: true, intervalMin: null })).toEqual({
      measuring: true,
      intervalMin: undefined,
    });
  });
});
