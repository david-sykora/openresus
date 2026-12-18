import { describe, expect, it } from "vitest";

import { startMachine } from "../machine/harness.test-support.js";
import { factoryProfile } from "../setup-profile.js";
import { STEADY_MONITORING, monitoringWith } from "./monitoring.test-support.js";
import { patientWith } from "./patient.test-support.js";
import { deriveVitalAreas, stackAreas } from "./vital-areas.js";
import { areaHeight } from "./vital-layout.js";
import { blank, dashes, text } from "./vital-rules.js";

import type { NibpView } from "../machine/index.js";
import type { SetupProfile } from "../setup-profile.js";
import type { PatientOverrides } from "./patient.test-support.js";
import type {
  Co2Area,
  HrArea,
  NibpArea,
  Spo2Area,
  TempArea,
  VitalArea,
  VitalInputs,
} from "./vital-areas.js";

const { settings } = startMachine().actor.getSnapshot().context;

/** The cuff is attached, so the NIBP area is drawn (L15-SCR-030). */
const CUFF: PatientOverrides = { attachments: { nibpCuff: true } };

function areasFor(
  overrides: PatientOverrides,
  rest: Partial<VitalInputs> = {},
): readonly VitalArea[] {
  return deriveVitalAreas({
    patient: patientWith(overrides),
    setup: factoryProfile,
    settings,
    spo2Ready: true,
    monitoring: STEADY_MONITORING,
    nowMs: 0,
    nibp: undefined,
    ...rest,
  });
}

function ids(areas: readonly VitalArea[]): readonly string[] {
  return areas.map((area) => area.id);
}

function find<TArea extends VitalArea>(areas: readonly VitalArea[], id: TArea["id"]): TArea {
  const found = areas.find((area): area is TArea => area.id === id);
  if (found === undefined) {
    throw new Error(`area ${id} is not drawn`);
  }
  return found;
}

describe("deriveVitalAreas visibility", () => {
  it("L15-SCR-030 draws only the HR area before the first patient snapshot (OQ-249)", () => {
    const areas = deriveVitalAreas({
      patient: undefined,
      setup: factoryProfile,
      settings,
      spo2Ready: true,
      monitoring: STEADY_MONITORING,
      nowMs: 0,
      nibp: undefined,
    });
    expect(ids(areas)).toEqual(["hr"]);
  });

  it("L15-SCR-030 draws no area for a sensor that is not attached", () => {
    expect(ids(areasFor({ attachments: { spo2Probe: false } }))).toEqual(["hr"]);
  });

  it("L15-SCR-030 draws the SpO2 area with the probe and the NIBP area with the cuff", () => {
    expect(ids(areasFor({}))).toEqual(["hr", "spo2"]);
    expect(ids(areasFor({ attachments: { spo2Probe: false, nibpCuff: true } }))).toEqual([
      "hr",
      "nibp",
    ]);
  });

  it("L15-SCR-087 adds the areas of every attachment in column order", () => {
    const areas = areasFor({
      attachments: { co2Line: true, tempProbe: true, nibpCuff: true },
    });
    expect(ids(areas)).toEqual(["hr", "spo2", "co2", "temp", "nibp"]);
  });

  it("L15-SCR-087 draws TEMP in the place of P2 when only the temperature probe is attached", () => {
    expect(ids(areasFor({ attachments: { tempProbe: true, nibpCuff: true } }))).toEqual([
      "hr",
      "spo2",
      "temp",
      "nibp",
    ]);
  });

  it("L15-SCR-087 never draws the P1 and P2 areas: 1.0 has no pressure channel (OQ-240)", () => {
    const areas = areasFor({
      attachments: { co2Line: true, tempProbe: true, nibpCuff: true },
    });
    expect(ids(areas)).not.toContain("p1");
    expect(ids(areas)).not.toContain("p2");
  });
});

describe("deriveVitalAreas colours", () => {
  const noEcgNoProbe: PatientOverrides = {
    attachments: { ecgLeads: { set: "none", off: [] }, pads: false, spo2Probe: false },
  };

  it("L15-SCR-031 keeps the HR area green with the ECG", () => {
    expect(find<HrArea>(areasFor({}), "hr").coloured).toBe(true);
  });

  it("L15-SCR-031 keeps the HR area green without an ECG source and without a probe", () => {
    const hr = find<HrArea>(
      areasFor(noEcgNoProbe, { monitoring: monitoringWith({ hrSource: "none" }) }),
      "hr",
    );
    expect(hr.coloured).toBe(true);
    expect(hr.value).toEqual(dashes());
  });

  it("L15-SCR-031 keeps the HR area green while it shows the pulse rate of the probe", () => {
    const hr = find<HrArea>(
      areasFor(
        { attachments: { ecgLeads: { set: "none", off: [] }, pads: false } },
        { monitoring: monitoringWith({ hrSource: "prSpo2" }) },
      ),
      "hr",
    );
    expect(hr.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.prSpo2" });
    expect(hr.coloured).toBe(true);
  });

  it("L15-SCR-031 draws the SpO2 area grey while the pleth is not shown in a channel", () => {
    expect(find<Spo2Area>(areasFor({}), "spo2").coloured).toBe(false);
  });

  it("L15-SCR-031 draws the SpO2 area coloured while the pleth is shown in a channel", () => {
    const shown = { ...settings, channel2: "spo2" } as const;
    expect(find<Spo2Area>(areasFor({}, { settings: shown }), "spo2").coloured).toBe(true);
    const shownLow = { ...settings, channel3: "spo2" } as const;
    expect(find<Spo2Area>(areasFor({}, { settings: shownLow }), "spo2").coloured).toBe(true);
  });
});

describe("deriveVitalAreas HR", () => {
  it("L15-SCR-031 takes the HR from the ECG with the label HR", () => {
    const hr = find<HrArea>(areasFor({}), "hr");
    expect(hr.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.hr" });
    expect(hr.value).toEqual(text("80"));
    expect(hr.coloured).toBe(true);
  });

  it("L15-SCR-033 takes the pulse rate from the probe when an electrode is off", () => {
    const hr = find<HrArea>(
      areasFor(
        { attachments: { ecgLeads: { set: "limb5", off: ["LL"] } } },
        { monitoring: monitoringWith({ hrSource: "prSpo2" }) },
      ),
      "hr",
    );
    expect(hr.header).toEqual({ kind: "key", key: "device.monitorL15.screen.header.prSpo2" });
    expect(hr.value).toEqual(text("80"));
  });

  it("L15-SCR-033 shows dashes for the pulse rate while no pulse is present", () => {
    const hr = find<HrArea>(
      areasFor(
        {
          attachments: { ecgLeads: { set: "none", off: [] }, pads: false },
          flags: { pulsePresent: false },
        },
        { monitoring: monitoringWith({ hrSource: "none" }) },
      ),
      "hr",
    );
    expect(hr.value).toEqual(dashes());
  });
});

describe("deriveVitalAreas SpO2", () => {
  it("L15-SCR-034 shows the saturation and the pulse bar of the probe", () => {
    const spo2 = find<Spo2Area>(areasFor({}), "spo2");
    expect(spo2.value).toEqual(text("98"));
    expect(spo2.pulseFill).toBe(0.45);
  });

  it("L15-PWR-008 shows dashes until the module is ready", () => {
    const spo2 = find<Spo2Area>(areasFor({}, { spo2Ready: false }), "spo2");
    expect(spo2.value).toEqual(dashes());
    expect(spo2.pulseFill).toBe(0);
  });

  it("L15-SCR-034 shows dashes while the module is not ready, with the probe attached", () => {
    expect(find<Spo2Area>(areasFor({}, { spo2Ready: false }), "spo2").value).toEqual(dashes());
  });
});

const BREATHING = monitoringWith({
  breaths: [
    { startedAtMs: 0, peakMmHg: 38, detectedAtMs: 0 },
    { startedAtMs: 3750, peakMmHg: 38, detectedAtMs: 3750 },
  ],
});

describe("deriveVitalAreas CO2", () => {
  it("L15-SCR-035 shows EtCO2 in the unit of the setup and the respiratory rate", () => {
    const co2 = find<Co2Area>(
      areasFor({ attachments: { co2Line: true } }, { monitoring: BREATHING, nowMs: 3750 }),
      "co2",
    );
    expect(co2.value).toEqual(text("38"));
    expect(co2.rr).toBe("16");
    expect(co2.unit).toBe("device.monitorL15.screen.unit.mmHg");
  });

  it.each([
    ["kPa", "device.monitorL15.screen.unit.kPa"],
    ["volPercent", "device.monitorL15.screen.unit.volPercent"],
  ] as const)("L15-SCR-035 labels the %s unit", (co2Units, key) => {
    const setup: SetupProfile = {
      ...factoryProfile,
      monitoring: { ...factoryProfile.monitoring, co2Units },
    };
    expect(find<Co2Area>(areasFor({ attachments: { co2Line: true } }, { setup }), "co2").unit).toBe(
      key,
    );
  });
});

describe("deriveVitalAreas TEMP and NIBP", () => {
  it("L15-SCR-086 shows the temperature in the unit of the setup", () => {
    const temp = find<TempArea>(areasFor({ attachments: { tempProbe: true } }), "temp");
    expect(temp.value).toEqual(text("36.8"));
    expect(temp.unit).toBe("device.monitorL15.screen.unit.celsius");
  });

  it("L15-SCR-086 labels the Fahrenheit unit", () => {
    const setup: SetupProfile = {
      ...factoryProfile,
      monitoring: { ...factoryProfile.monitoring, temperatureUnit: "fahrenheit" },
    };
    const temp = find<TempArea>(areasFor({ attachments: { tempProbe: true } }, { setup }), "temp");
    expect(temp.unit).toBe("device.monitorL15.screen.unit.fahrenheit");
  });

  it("SC-120 L15-SCR-030 shows dashes in all three positions of the NIBP area until a measurement exists", () => {
    const nibp = find<NibpArea>(areasFor(CUFF), "nibp");
    expect(nibp.systolic).toEqual(dashes());
    expect(nibp.diastolic).toEqual(dashes());
    expect(nibp.mean).toEqual(dashes());
    expect(nibp.countdown).toBeUndefined();
  });

  it("SC-118 L15-SCR-036 shows the result with its mean and the countdown", () => {
    const view: NibpView = {
      measuring: false,
      liveMmHg: undefined,
      result: { systolic: 120, diastolic: 80, mean: 93 },
      countdown: "04:30",
    };
    const nibp = find<NibpArea>(areasFor(CUFF, { nibp: view }), "nibp");
    expect(nibp.systolic).toEqual(text("120"));
    expect(nibp.diastolic).toEqual(text("80"));
    expect(nibp.mean).toEqual(text("93"));
    expect(nibp.countdown).toBe("04:30");
  });

  it("SC-119 L15-NBP-002 shows the live cuff number alone in the systolic position", () => {
    const view: NibpView = {
      measuring: true,
      liveMmHg: 112,
      result: undefined,
      countdown: undefined,
    };
    const nibp = find<NibpArea>(areasFor(CUFF, { nibp: view }), "nibp");
    expect(nibp.systolic).toEqual(text("112"));
    expect(nibp.diastolic).toEqual(blank());
    expect(nibp.mean).toEqual(blank());
    expect(nibp.countdown).toBeUndefined();
  });

  it("SC-121 L15-SCR-085 shows the countdown above dashes while no result exists", () => {
    const view: NibpView = {
      measuring: false,
      liveMmHg: undefined,
      result: undefined,
      countdown: "02:00",
    };
    const nibp = find<NibpArea>(areasFor(CUFF, { nibp: view }), "nibp");
    expect(nibp.systolic).toEqual(dashes());
    expect(nibp.countdown).toBe("02:00");
  });
});

describe("stackAreas", () => {
  it("L15-SCR-087 stacks the visible areas without gaps from the top (OQ-173)", () => {
    const placed = stackAreas(areasFor({ attachments: { co2Line: true, nibpCuff: true } }));
    expect(placed.map((entry) => entry.top)).toEqual([0, 75, 133, 191]);
    expect(placed.map((entry) => entry.height)).toEqual([
      areaHeight("hr"),
      areaHeight("spo2"),
      areaHeight("co2"),
      areaHeight("nibp"),
    ]);
  });
});
