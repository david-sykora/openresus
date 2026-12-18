import { describe, expect, it } from "vitest";

import {
  MONITOR_CAPABILITIES,
  MONITOR_G1_DEFAULT_ENERGY_J,
  SETUP_PROFILE_SCHEMAS,
  builtinSetupProfilesOf,
} from "@openresus/protocol";
import type { DeviceId, SetupProfileOf } from "@openresus/protocol";

import { deviceRegistry, findDeviceDefinition } from "../../devices/registry.js";
import { SUMMARY_CHIP_IDS, profileSummary, visibleChipIds } from "./profile-summary.js";

import type { SummaryText, SummaryValues } from "./profile-summary.js";

/** Words that show what the mapping asked for. */
const TEXT: SummaryText = {
  option: (path, value) => `${path}=${String(value)}`,
  mode: (mode) => `mode:${mode}`,
  joules: (energies) => `${energies.join("/")} J`,
  metronomeOn: (ratio) => `on ${ratio}`,
  metronomeOff: "off",
  both: (manual, aed) => `${manual} + AED ${aed}`,
};

function builtin(model: DeviceId, profileId: string): unknown {
  const profile = builtinSetupProfilesOf(model).find((entry) => entry.id === profileId);
  if (profile === undefined) {
    throw new Error(`no ${profileId} profile of ${model}`);
  }
  return profile.profile;
}

function summaryOf(model: DeviceId, profile: unknown): SummaryValues {
  const definition = findDeviceDefinition(model, deviceRegistry);
  if (definition === undefined) {
    throw new Error(`no ${model}`);
  }
  return profileSummary(model, profile, definition, TEXT);
}

function l15(profileId: string): SetupProfileOf<"monitor-l15"> {
  return SETUP_PROFILE_SCHEMAS["monitor-l15"].parse(builtin("monitor-l15", profileId));
}

function c3(profileId: string): SetupProfileOf<"monitor-c3"> {
  return SETUP_PROFILE_SCHEMAS["monitor-c3"].parse(builtin("monitor-c3", profileId));
}

describe("the summary chips of the profile card", () => {
  it("PV-09 has the five chips in the order Start, Default mode, Energy, Metronome, ECG transmission target", () => {
    expect(SUMMARY_CHIP_IDS).toEqual(["start", "mode", "energy", "metronome", "transmission"]);
  });

  it("PV-09 reads the chips of MonitorL15 from the factory profile", () => {
    expect(summaryOf("monitor-l15", l15("factory"))).toEqual({
      start: "simulation.startMode=realistic",
      mode: "mode:manual",
      energy: "200 J",
      metronome: "on 30:2",
      transmission: "Site 1",
    });
  });

  it("PV-09 takes the start of MonitorL15 from simulation.startMode, not from the mode at power-on", () => {
    const training = summaryOf("monitor-l15", l15("aed-training"));
    expect(training.start).toBe("simulation.startMode=instant");
    expect(training.mode).toBe("mode:aed");
  });

  it("PV-09 reads the default mode of MonitorL15 by the L15-PWR-010 rule", () => {
    const factory = l15("factory");
    const mode = (access: "manualDirect" | "aedConfirmOnce", channel: "II" | "paddles"): unknown =>
      summaryOf("monitor-l15", {
        ...factory,
        manual: { ...factory.manual, manualAccess: access },
        monitoring: { ...factory.monitoring, channel1Default: channel },
      }).mode;
    expect(mode("manualDirect", "II")).toBe("mode:manual");
    expect(mode("aedConfirmOnce", "paddles")).toBe("mode:aed");
    expect(mode("aedConfirmOnce", "II")).toBe("mode:advisory");
  });

  it("PV-09 OQ-378 shows the energy protocol of MonitorL15, else the default energy of the pads", () => {
    const factory = l15("factory");
    expect(
      summaryOf("monitor-l15", {
        ...factory,
        manual: { ...factory.manual, energyProtocolJ: [150, 200, 300] },
      }).energy,
    ).toBe("150/200/300 J");
    expect(summaryOf("monitor-l15", factory).energy).toBe("200 J");
  });

  it("PV-09 shows the metronome of MonitorL15 as on with the adult ratio, or off", () => {
    const factory = l15("factory");
    expect(
      summaryOf("monitor-l15", {
        ...factory,
        metronome: { ...factory.metronome, metronome: false },
      }).metronome,
    ).toBe("off");
  });

  it("PV-09 shows the default transmission site of MonitorL15, else the first site, else a dash", () => {
    const factory = l15("factory");
    const sites = (names: string[], defaultSite: string | null): unknown =>
      summaryOf("monitor-l15", {
        ...factory,
        transmission: { ...factory.transmission, sites: names, defaultSite },
      }).transmission;
    expect(summaryOf("monitor-l15", l15("als-training")).transmission).toBe("Cardiac centre");
    expect(sites([], null)).toBeUndefined();
    expect(sites(["A", "B"], null)).toBe("A");
    expect(sites(["A", "B"], "B")).toBe("B");
  });

  it("PV-09 OQ-851 C3-PWR-020 shows a dash for the default mode of MonitorC3: the key at switch-on decides", () => {
    for (const profile of ["factory", "aed-training", "als-training"]) {
      expect(summaryOf("monitor-c3", c3(profile)).mode).toBeUndefined();
    }
  });

  it("PV-09 C3-SET-156 reads the chips of MonitorC3 from the factory profile, with the first destination for the transmission", () => {
    expect(summaryOf("monitor-c3", c3("factory"))).toEqual({
      start: "simulation.startMode=realistic",
      mode: undefined,
      energy: "200 J",
      metronome: "metronome.autostartManual=off",
      transmission: "Site 1",
    });
  });

  it("PV-09 C3-SET-158 shows the default destination of MonitorC3, else the first destination, else a dash", () => {
    const destinations = (
      names: readonly string[],
      defaultDestination: string | null,
    ): string | undefined =>
      summaryOf("monitor-c3", {
        ...c3("factory"),
        telemetry: {
          destinations: names.map((name) => ({ name, kind: "fax" })),
          defaultDestination,
        },
      }).transmission;
    expect(summaryOf("monitor-c3", c3("als-training")).transmission).toBe("Cardiac centre");
    expect(destinations(["A", "B"], null)).toBe("A");
    expect(destinations(["A", "B"], "B")).toBe("B");
    expect(destinations([], null)).toBeUndefined();
  });

  it("PV-09 takes the start of MonitorC3 from simulation.startMode and the metronome from the autostart modes", () => {
    const training = summaryOf("monitor-c3", c3("als-training"));
    expect(training.start).toBe("simulation.startMode=instant");
    expect(training.metronome).toBe("metronome.autostartManual=adult30to2");
    const factory = c3("factory");
    expect(
      summaryOf("monitor-c3", {
        ...factory,
        metronome: { ...factory.metronome, autostartManual: "off", autostartAed: "adult30to2" },
      }).metronome,
    ).toBe("metronome.autostartManual=off + AED metronome.autostartAed=adult30to2");
  });

  it("PV-09 shows the energies of MonitorC3 once when they agree, both when they differ, and the off word", () => {
    const factory = c3("factory");
    const energy = (manual: 100 | 150 | 200 | "off", aed: 150 | 200): unknown =>
      summaryOf("monitor-c3", {
        ...factory,
        defib: { ...factory.defib, autoEnergyManualAdultJ: manual, autoEnergyAedAdultJ: aed },
      }).energy;
    expect(energy(150, 150)).toBe("150 J");
    expect(energy(100, 200)).toBe("100 J + AED 200 J");
    expect(energy("off", 200)).toBe("defib.autoEnergyManualAdultJ=off + AED 200 J");
  });

  it("PV-09 gives dashes for values that are not the profile of the model", () => {
    const none: SummaryValues = {
      start: undefined,
      mode: undefined,
      energy: undefined,
      metronome: undefined,
      transmission: undefined,
    };
    expect(summaryOf("monitor-l15", { manual: 1 })).toEqual(none);
    expect(summaryOf("monitor-c3", "nothing")).toEqual(none);
  });
});

describe("the summary chips of MonitorB8 (PR-11)", () => {
  /** The reader of MonitorB8 does not use the definition, so any definition serves. */
  function b8Summary(profile: unknown): SummaryValues {
    const definition = findDeviceDefinition("monitor-l15", deviceRegistry);
    if (definition === undefined) {
      throw new Error("no monitor-l15");
    }
    return profileSummary("monitor-b8", profile, definition, TEXT);
  }

  it("PR-11 fills only the start chip, from simulation.startMode, and leaves every other chip a dash", () => {
    expect(b8Summary(builtin("monitor-b8", "factory"))).toEqual({
      start: "simulation.startMode=realistic",
      mode: undefined,
      energy: undefined,
      metronome: undefined,
      transmission: undefined,
    });
  });

  it("PR-11 takes the start of the training profiles from their start mode", () => {
    expect(b8Summary(builtin("monitor-b8", "als-training")).start).toBe(
      "simulation.startMode=instant",
    );
    expect(b8Summary(builtin("monitor-b8", "alarm-training")).start).toBe(
      "simulation.startMode=instant",
    );
  });

  it("PR-11 gives dashes for values that are not a MonitorB8 profile", () => {
    const none: SummaryValues = {
      start: undefined,
      mode: undefined,
      energy: undefined,
      metronome: undefined,
      transmission: undefined,
    };
    expect(b8Summary({ simulation: 1 })).toEqual(none);
    expect(b8Summary(builtin("monitor-c3", "factory"))).toEqual(none);
  });
});

/** The profile of MonitorD3 and the parts of it that the chips read. */
type D3Profile = SetupProfileOf<"monitor-d3">;

/** What a test changes in the factory profile of MonitorD3. */
interface D3Change {
  readonly manualEnergy?: D3Profile["manual"]["defaultEnergyAdu"];
  readonly aedEnergies?: readonly [
    D3Profile["aed"]["energyAdu1"],
    D3Profile["aed"]["energyAdu2"],
    D3Profile["aed"]["energyAdu3"],
  ];
  readonly shockSeries?: D3Profile["aed"]["shockSeries"];
  readonly metronome?: boolean;
  readonly mode?: D3Profile["cpr"]["modeAdu"];
}

describe("the summary chips of MonitorD3", () => {
  /** The reader of MonitorD3 uses no derived value of a definition, so any definition serves. */
  function d3Summary(profile: unknown): SummaryValues {
    const definition = findDeviceDefinition("monitor-l15", deviceRegistry);
    if (definition === undefined) {
      throw new Error("no monitor-l15");
    }
    return profileSummary("monitor-d3", profile, definition, TEXT);
  }

  function d3(profileId: string): SetupProfileOf<"monitor-d3"> {
    return SETUP_PROFILE_SCHEMAS["monitor-d3"].parse(builtin("monitor-d3", profileId));
  }

  /** The factory profile with another manual default energy, AED energies, shock series and metronome. */
  function d3With(change: D3Change): SetupProfileOf<"monitor-d3"> {
    const factory = d3("factory");
    const [first, second, third] = change.aedEnergies ?? [
      factory.aed.energyAdu1,
      factory.aed.energyAdu2,
      factory.aed.energyAdu3,
    ];
    return {
      ...factory,
      manual: { ...factory.manual, defaultEnergyAdu: change.manualEnergy ?? 200 },
      aed: {
        ...factory.aed,
        energyAdu1: first,
        energyAdu2: second,
        energyAdu3: third,
        shockSeries: change.shockSeries ?? factory.aed.shockSeries,
      },
      cpr: {
        ...factory.cpr,
        metronome: change.metronome ?? factory.cpr.metronome,
        modeAdu: change.mode ?? factory.cpr.modeAdu,
      },
    };
  }

  it("shows dashes for start, mode and transmission of every built-in profile: the mode knob decides and the model has no network", () => {
    for (const id of ["factory", "als-training", "aed-training"]) {
      const chips = d3Summary(builtin("monitor-d3", id));
      expect(chips.start).toBeUndefined();
      expect(chips.mode).toBeUndefined();
      expect(chips.transmission).toBeUndefined();
    }
  });

  it("reads the chips of the factory profile: one energy text, as the manual default equals the one AED energy, and the metronome 30:2", () => {
    expect(d3Summary(builtin("monitor-d3", "factory"))).toEqual({
      start: undefined,
      mode: undefined,
      energy: "200 J",
      metronome: "on 30:2",
      transmission: undefined,
    });
  });

  it("reads the chips of als-training like those of the factory profile", () => {
    expect(d3Summary(builtin("monitor-d3", "als-training"))).toEqual(
      d3Summary(builtin("monitor-d3", "factory")),
    );
  });

  it("shows the manual and the AED energies when they differ: the series of three shocks", () => {
    const chips = d3Summary(d3With({ shockSeries: 3 }));
    expect(chips.energy).toBe("200 J + AED 200/300/360 J");
  });

  it("shows the manual and the AED energies when the first AED energy differs from the manual default", () => {
    expect(d3Summary(d3With({ manualEnergy: 150 })).energy).toBe("150 J + AED 200 J");
    expect(d3Summary(d3With({ aedEnergies: [100, 200, 300], manualEnergy: 100 })).energy).toBe(
      "100 J",
    );
  });

  it("shows one text only for one AED shock of the manual energy; a series of two equal shocks shows both", () => {
    expect(
      d3Summary(d3With({ manualEnergy: 200, aedEnergies: [200, 200, 200], shockSeries: 2 })).energy,
    ).toBe("200 J + AED 200/200 J");
    expect(d3Summary(d3With({ manualEnergy: 300, aedEnergies: [300, 300, 360] })).energy).toBe(
      "300 J",
    );
  });

  it("shows the metronome as off when cpr.metronome is off", () => {
    expect(d3Summary(d3With({ metronome: false })).metronome).toBe("off");
    expect(d3Summary(d3With({ metronome: false, mode: "15:2" })).metronome).toBe("off");
  });

  it("shows a ratio through the metronome text and compressions only through its option label", () => {
    expect(d3Summary(d3With({ mode: "15:2" })).metronome).toBe("on 15:2");
    expect(d3Summary(d3With({ mode: "30:2" })).metronome).toBe("on 30:2");
    expect(d3Summary(d3With({ mode: "compressionOnly" })).metronome).toBe(
      "cpr.modeAdu=compressionOnly",
    );
  });

  it("gives dashes for values that are not a MonitorD3 profile", () => {
    const none: SummaryValues = {
      start: undefined,
      mode: undefined,
      energy: undefined,
      metronome: undefined,
      transmission: undefined,
    };
    expect(d3Summary({ simulation: 1 })).toEqual(none);
    expect(d3Summary(null)).toEqual(none);
    expect(d3Summary(builtin("monitor-c3", "factory"))).toEqual(none);
  });

  it("NT-07 keeps every chip for MonitorD3, which can shock and has a metronome", () => {
    expect(visibleChipIds(MONITOR_CAPABILITIES["monitor-d3"])).toEqual(SUMMARY_CHIP_IDS);
  });
});

describe("the summary chips of MonitorG1 (G1-SET-005)", () => {
  /** The reader of MonitorG1 uses no derived value of a definition, so any definition serves. */
  function g1Summary(profile: unknown): SummaryValues {
    const definition = findDeviceDefinition("monitor-l15", deviceRegistry);
    if (definition === undefined) {
      throw new Error("no monitor-l15");
    }
    return profileSummary("monitor-g1", profile, definition, TEXT);
  }

  const ENERGY_ONLY: SummaryValues = {
    start: undefined,
    mode: undefined,
    energy: "200 J",
    metronome: undefined,
    transmission: undefined,
  };

  it.each(["factory", "als-training"])(
    "G1-SET-005 shows a dash for every chip of the profile %s except the energy 200 J",
    (profileId) => {
      expect(g1Summary(builtin("monitor-g1", profileId))).toEqual(ENERGY_ONLY);
    },
  );

  it("G1-SET-005 takes the energy from the fixed default, not from the profile", () => {
    expect(MONITOR_G1_DEFAULT_ENERGY_J).toBe(200);
    expect(g1Summary({})).toEqual(ENERGY_ONLY);
  });

  it("G1-SET-005 gives dashes for values that are not a MonitorG1 profile", () => {
    const none: SummaryValues = { ...ENERGY_ONLY, energy: undefined };
    expect(g1Summary({ energyJ: 150 })).toEqual(none);
    expect(g1Summary(null)).toEqual(none);
    expect(g1Summary(builtin("monitor-b8", "factory"))).toEqual(none);
  });

  it("keeps the energy chip for MonitorG1, which can shock, and leaves out the metronome chip", () => {
    expect(visibleChipIds(MONITOR_CAPABILITIES["monitor-g1"])).toEqual([
      "start",
      "mode",
      "energy",
      "transmission",
    ]);
  });
});

describe("visibleChipIds (NT-07)", () => {
  it("NT-07 keeps every chip in order while the session can shock and has a metronome", () => {
    expect(visibleChipIds(MONITOR_CAPABILITIES["monitor-l15"])).toEqual(SUMMARY_CHIP_IDS);
    expect(visibleChipIds(MONITOR_CAPABILITIES["monitor-c3"])).toEqual(SUMMARY_CHIP_IDS);
  });

  it("NT-07 leaves out energy and metronome for a session without shock and metronome", () => {
    expect(visibleChipIds(MONITOR_CAPABILITIES["monitor-b8"])).toEqual([
      "start",
      "mode",
      "transmission",
    ]);
  });

  it("NT-07 leaves out one chip at a time by its own capability", () => {
    const l15 = MONITOR_CAPABILITIES["monitor-l15"];

    expect(visibleChipIds({ ...l15, shock: false })).toEqual([
      "start",
      "mode",
      "metronome",
      "transmission",
    ]);
    expect(visibleChipIds({ ...l15, metronome: false })).toEqual([
      "start",
      "mode",
      "energy",
      "transmission",
    ]);
  });
});
