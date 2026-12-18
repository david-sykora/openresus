import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { ContractError } from "@openresus/device-sdk";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_COMMAND_SCHEMAS,
  DEVICE_KINDS,
  DEVICE_STATUS_SCHEMAS,
  MONITOR_C3_SETUP_PROFILES,
  MonitorC3SetupProfileSchema,
  emptyConditionsView,
  monitorC3FactoryProfile,
} from "@openresus/protocol";

import { catalogueText } from "./catalogue.test-support.js";
import { monitorC3 } from "./definition.js";
import { createTestHost } from "./host.test-support.js";
import { monitoredPatient } from "./monitoring/fixtures.test-support.js";

afterEach(cleanup);

describe("MonitorC3 manifest", () => {
  it("describes the monitor monitor-c3 on the stage of its art, 1521.35 by 1080, with the protocol's actions", () => {
    const { manifest } = monitorC3;
    expect(manifest.id).toBe("monitor-c3");
    expect(manifest.kind).toBe("monitor");
    expect(manifest.kind).toBe(DEVICE_KINDS["monitor-c3"]);
    expect(manifest.stage).toEqual({ width: 1521.35, height: 1080 });
    expect(manifest.actions).toBe(ALLOWED_DEVICE_ACTIONS["monitor-c3"]);
  });

  it("shows the parameters of the fixed view: HR, SpO2 with its pulse bar, NIBP and CO2", () => {
    expect(monitorC3.manifest.parameters).toEqual([
      "hr",
      "spo2",
      "perfusionIndex",
      "systolic",
      "diastolic",
      "mean",
      "etco2",
    ]);
  });

  it("names the model with a title key that exists in English and Czech", () => {
    expect(monitorC3.manifest.titleKey).toBe("device.monitorC3.name");
    expect(catalogueText("en", monitorC3.manifest.titleKey)).toBe("MonitorC3");
    expect(catalogueText("cs", monitorC3.manifest.titleKey)).toBe("MonitorC3");
  });
});

describe("MonitorC3 schemas and profiles", () => {
  it("offers factory, aed-training and als-training from the protocol", () => {
    expect(Object.keys(monitorC3.setupProfiles)).toEqual([
      "factory",
      "aed-training",
      "als-training",
    ]);
    expect(monitorC3.setupProfiles).toBe(MONITOR_C3_SETUP_PROFILES);
    expect(monitorC3.setupProfiles["factory"]).toBe(monitorC3FactoryProfile);
    for (const profile of Object.values(monitorC3.setupProfiles)) {
      expect(monitorC3.setupProfileSchema.safeParse(profile).success).toBe(true);
    }
  });

  it("uses the setup profile schema, the status schema and the command schema of the protocol", () => {
    expect(monitorC3.setupProfileSchema).toBe(MonitorC3SetupProfileSchema);
    expect(monitorC3.statusSchema).toBe(DEVICE_STATUS_SCHEMAS["monitor-c3"]);
    expect(monitorC3.commandSchema).toBe(DEVICE_COMMAND_SCHEMAS["monitor-c3"]);
    expect(monitorC3.commandSchema.safeParse({ type: "setAuxPower", on: true }).success).toBe(true);
    expect(monitorC3.commandSchema.safeParse({ type: "noSuchCommand" }).success).toBe(false);
  });

  it("has no derived setup values: the device has no start-mode setting", () => {
    expect(monitorC3.derivedSetupValues).toEqual([]);
  });
});

describe("MonitorC3 profile hint", () => {
  it("FD-04 carries the key of its profile hint with a text in English and Czech", () => {
    expect(monitorC3.profileHintKey).toBe("device.monitorC3.profileHint");
    const key = monitorC3.profileHintKey ?? "common.app.name";
    expect(catalogueText("en", key)).toBe(
      "Items of the Simulation group apply at once; other settings apply at the next power-on.",
    );
    expect(catalogueText("cs", key)).toBe(
      "Položky skupiny Simulace platí hned, ostatní nastavení při příštím zapnutí.",
    );
  });
});

describe("MonitorC3 battery slots", () => {
  it("labels exactly the slots of the conditions view, in English and Czech", () => {
    const labels = Object.entries(monitorC3.batterySlotLabelKeys ?? {});
    const slots = emptyConditionsView("monitor-c3").batteries.map((entry) => entry.slot);
    expect(slots).toEqual(["slot1", "slot2", "slot3"]);
    expect(labels.map(([slot]) => slot)).toEqual(slots);
    expect(labels.map(([, key]) => catalogueText("en", key))).toEqual([
      "Display module",
      "Patient module",
      "Therapy module",
    ]);
    expect(labels.map(([, key]) => catalogueText("cs", key))).toEqual([
      "Modul displeje",
      "Pacientský modul",
      "Terapeutický modul",
    ]);
  });
});

describe("MonitorC3 createDevice", () => {
  it("rejects a setup profile that does not match the schema", () => {
    const { context } = createTestHost(monitorC3FactoryProfile);
    expect(() =>
      monitorC3.createDevice({ ...context, setup: { ...monitorC3FactoryProfile, system: {} } }),
    ).toThrow(ContractError);
  });

  it("creates a device that renders the art, reports its status and subscribes to commands", () => {
    const { context, clock, statuses, commandSubscriptions } =
      createTestHost(monitorC3FactoryProfile);
    const instance = monitorC3.createDevice(context);
    const view = render(() => <instance.View />);
    expect(view.getByTestId("monitor-c3")).toBeTruthy();
    expect(monitorC3.statusSchema.safeParse(instance.status()).success).toBe(true);
    expect(instance.status()).toEqual({
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 100, slot2: 100, slot3: 100 },
      mains: false,
    });
    expect(statuses).toEqual([instance.status()]);
    expect(commandSubscriptions()).toBe(1);
    // A device that starts switched off starts no timer on the host clock.
    expect(clock.pendingTimerCount()).toBe(0);
    instance.dispose();
  });

  it("C3-L12-034 C3-L12-052 TL-02 TL-11 publishes the 12-lead field with no record and no request to open one, also with a patient", () => {
    const { context } = createTestHost(monitorC3FactoryProfile);
    const instance = monitorC3.createDevice({ ...context, patient: () => monitoredPatient() });

    expect(instance.twelveLead).toBeDefined();
    expect(instance.twelveLead?.records()).toEqual([]);
    expect(instance.twelveLead?.openRequest()).toBeUndefined();
    instance.dispose();
  });
});
