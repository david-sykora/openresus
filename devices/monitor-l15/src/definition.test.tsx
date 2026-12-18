import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type { DeviceContext } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_STATUS_SCHEMAS,
  DeviceInstanceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  MONITOR_L15_LANGUAGES,
  MonitorL15StatusSchema,
  VitalsSchema,
} from "@openresus/protocol";

import { monitorL15 } from "./definition.js";
import { monitorL15 as exportedDefinition } from "./index.js";
import { deviceLayout } from "./layout.generated.js";
import { patientWith } from "./screen/patient.test-support.js";
import { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
import { aedPasscodeProfile, aedTrainingProfile, alsTrainingProfile } from "./setup-profiles.js";

afterEach(cleanup);

function createContext(setup: unknown, locale = "en"): DeviceContext<unknown> {
  const clock = createFakeClock(0);
  return {
    clock,
    rng: createSeededRng(1),
    audio: createRecordingAudioService(clock),
    i18n: createTranslator({ locale, catalogues }),
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup,
    patient: () => undefined,
    sendAction: () => undefined,
    logEvent: () => undefined,
    reportStatus: () => undefined,
    commands: { subscribe: () => () => undefined },
  };
}

describe("MonitorL15 manifest", () => {
  it("identifies the device as the monitor monitor-l15 on the stage of its art, 1744.17 by 1080", () => {
    expect(monitorL15.manifest.id).toBe("monitor-l15");
    expect(monitorL15.manifest.kind).toBe("monitor");
    expect(monitorL15.manifest.stage).toEqual({ width: 1744.17, height: 1080 });
    expect(monitorL15.manifest.stage).toEqual({
      width: deviceLayout.stage.width,
      height: deviceLayout.stage.height,
    });
  });

  it("declares the protocol action list as the actions of the device", () => {
    expect(monitorL15.manifest.actions).toEqual(ALLOWED_DEVICE_ACTIONS["monitor-l15"]);
    expect(monitorL15.manifest.actions.length).toBeGreaterThan(0);
  });

  it("displays every vital sign parameter once", () => {
    const parameters = monitorL15.manifest.parameters;
    expect(new Set(parameters).size).toBe(parameters.length);
    expect([...parameters].sort()).toEqual(Object.keys(VitalsSchema.shape).sort());
  });

  it("has a title that both catalogues translate", () => {
    for (const locale of MONITOR_L15_LANGUAGES) {
      const missing: string[] = [];
      const i18n = createTranslator({
        locale,
        catalogues,
        onMissing: (event) => missing.push(event.key),
      });
      expect(i18n.t("device.monitorL15.name")).toBe("MonitorL15");
      expect(missing).toEqual([]);
    }
    expect(monitorL15.manifest.titleKey).toBe("device.monitorL15.name");
  });
});

describe("MonitorL15 setup profiles", () => {
  it("L15-SET-200 L15-SET-201 offers the factory, aed-training, aed-passcode and als-training profiles", () => {
    expect(Object.keys(monitorL15.setupProfiles)).toEqual([
      "factory",
      "aed-training",
      "aed-passcode",
      "als-training",
    ]);
    expect(monitorL15.setupProfiles["aed-passcode"]).toBe(aedPasscodeProfile);
    expect(monitorL15.setupProfiles["factory"]).toBe(factoryProfile);
    expect(monitorL15.setupProfiles["aed-training"]).toBe(aedTrainingProfile);
    expect(monitorL15.setupProfiles["als-training"]).toBe(alsTrainingProfile);
  });

  it("validates every profile with the setup profile schema of the device", () => {
    expect(monitorL15.setupProfileSchema).toBe(SetupProfileSchema);
    for (const profile of Object.values(monitorL15.setupProfiles)) {
      expect(monitorL15.setupProfileSchema.safeParse(profile).success).toBe(true);
    }
  });
});

describe("MonitorL15 status schema", () => {
  it("uses the status schema the protocol declares for monitor-l15", () => {
    expect(monitorL15.statusSchema).toBe(DEVICE_STATUS_SCHEMAS["monitor-l15"]);
    expect(monitorL15.statusSchema).toBe(MonitorL15StatusSchema);
  });

  it("accepts a status with powered, mode and batteries and rejects a wrong one", () => {
    const full = {
      powered: true,
      setupProfileId: FACTORY_SETUP_PROFILE_ID,
      mode: "aed",
      batteries: {
        well1: { kind: "charged", chargePercent: 80 },
        well2: { kind: "absent" },
      },
    };
    expect(monitorL15.statusSchema.safeParse(full).success).toBe(true);
    expect(
      monitorL15.statusSchema.safeParse({
        powered: false,
        setupProfileId: FACTORY_SETUP_PROFILE_ID,
      }).success,
    ).toBe(true);
    expect(monitorL15.statusSchema.safeParse({ powered: "yes" }).success).toBe(false);
    expect(monitorL15.statusSchema.safeParse({ ...full, mode: "sleep" }).success).toBe(false);
  });
});

describe("MonitorL15 device", () => {
  it("creates a switched-off device with a view and a valid status", () => {
    const device = monitorL15.createDevice(createContext(factoryProfile));
    expect(device.View).toBeTypeOf("function");
    const status = device.status();
    expect(status).toEqual({ powered: false, setupProfileId: FACTORY_SETUP_PROFILE_ID });
    expect(monitorL15.statusSchema.safeParse(status).success).toBe(true);
    expect(() => {
      device.dispose();
    }).not.toThrow();
  });

  it("draws the front panel and the dark screen of a device that is off", () => {
    const device = monitorL15.createDevice(createContext(factoryProfile));
    const view = render(() => <device.View />);
    expect(view.getByTestId("monitor-l15")).toBeTruthy();
    expect(view.getByTestId("screen")).toBeTruthy();
    expect(view.getByTestId("off-frame")).toBeTruthy();
    device.dispose();
  });

  it("creates a device from every setup profile and in both languages", () => {
    for (const profile of Object.values(monitorL15.setupProfiles)) {
      for (const locale of MONITOR_L15_LANGUAGES) {
        expect(monitorL15.createDevice(createContext(profile, locale)).View).toBeTypeOf("function");
      }
    }
  });

  it("refuses a setup profile that does not match the schema", () => {
    expect(() => monitorL15.createDevice(createContext({ ...factoryProfile, extra: 1 }))).toThrow(
      /monitor-l15/u,
    );
    expect(() => monitorL15.createDevice(createContext(undefined))).toThrow(/invalid/u);
  });

  it("TL-11 publishes the 12-lead field with no record and no request to open one", () => {
    const device = monitorL15.createDevice(createContext(factoryProfile));
    expect(device.twelveLead).toBeDefined();
    expect(device.twelveLead?.records()).toEqual([]);
    expect(device.twelveLead?.openRequest()).toBeUndefined();
    device.dispose();
  });

  it("L15-L12-007 keeps the 12-lead field empty while a patient is monitored", () => {
    const device = monitorL15.createDevice({
      ...createContext(factoryProfile),
      patient: () => patientWith(),
    });
    expect(device.twelveLead?.records()).toEqual([]);
    expect(device.twelveLead?.openRequest()).toBeUndefined();
    device.dispose();
  });

  it("exports the definition from the package entry", () => {
    expect(exportedDefinition).toBe(monitorL15);
  });
});

describe("MonitorL15 profile hint", () => {
  it("carries the key of its profile hint with a text in English and Czech", () => {
    const key = "device.monitorL15.profileHint";
    expect(monitorL15.profileHintKey).toBe(key);
    const text = (locale: "en" | "cs"): string => createTranslator({ locale, catalogues }).t(key);
    expect(text("en")).toBe(
      "SpO2 and CO2 waveforms switch at once; other settings apply at the next power-on.",
    );
    expect(text("cs")).toBe(
      "Křivky SpO2 a CO2 se přepnou hned, ostatní nastavení při příštím zapnutí.",
    );
  });
});
