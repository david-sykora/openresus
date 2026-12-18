import { createSignal } from "solid-js";
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { z } from "zod";

import { catalogues, createTranslator } from "@openresus/i18n";
import { createFakeClock, createSeededRng } from "@openresus/kernel";
import {
  DEVICE_COMMAND_SCHEMAS,
  DeviceInstanceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  SessionTimeMsSchema,
  monitorL15FactoryProfile,
} from "@openresus/protocol";
import type { DeviceAction, DeviceCommand, EventLogEntry } from "@openresus/protocol";

import { createRecordingAudioService } from "../audio/recording-audio-service.js";
import { ContractError } from "./contract-error.js";
import { defineDevice } from "./define-device.js";

import type {
  AnyDeviceDefinition,
  DeviceCommandListener,
  DeviceCommands,
  DeviceContext,
  DeviceDefinition,
  DeviceManifest,
  EcgLeadsDescription,
  ReadonlySignal,
} from "./contract-types.js";
import type { DerivedSetupShortcut, SetupLabelLookups } from "./setup-descriptors.js";
import type { Component } from "solid-js";

const SetupSchema = z.strictObject({ volume: z.number().min(0).max(10) });
const StatusSchema = z.strictObject({ powered: z.boolean() });

type Setup = z.infer<typeof SetupSchema>;
type Status = z.infer<typeof StatusSchema>;

const MANIFEST: DeviceManifest = {
  id: "monitor-l15",
  kind: "monitor",
  titleKey: "common.app.name",
  stage: { width: 1920, height: 1080 },
  parameters: ["hr", "spo2"],
  actions: ["powerChanged"],
};

const emptyView: Component = () => undefined;

function noop(): void {
  // A device without resources has nothing to dispose.
}

const factorySpy = vi.fn<(setup: Setup) => void>();

const typedDefinition: DeviceDefinition<Setup, Status> = {
  manifest: MANIFEST,
  setupProfileSchema: SetupSchema,
  setupProfiles: { factory: { volume: 5 } },
  statusSchema: StatusSchema,
  commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-l15"],
  setupFields: [],
  derivedSetupValues: [],
  createDevice: (context) => {
    factorySpy(context.setup);
    const [status, setStatus] = createSignal<Status>({ powered: false });
    context.reportStatus({ powered: false });
    context.sendAction({
      type: "powerChanged",
      on: true,
      at: SessionTimeMsSchema.parse(0),
    });
    setStatus({ powered: context.setup.volume > 0 });
    return { View: emptyView, status, dispose: noop };
  },
};

const testDevice = defineDevice(typedDefinition);

interface TestContext {
  readonly context: DeviceContext<unknown>;
  readonly sent: DeviceAction[];
  readonly reported: unknown[];
  readonly logged: EventLogEntry[];
}

function createTestContext(setup: unknown): TestContext {
  const clock = createFakeClock(0);
  const sent: DeviceAction[] = [];
  const reported: unknown[] = [];
  const logged: EventLogEntry[] = [];
  const context: DeviceContext<unknown> = {
    clock,
    rng: createSeededRng(1),
    audio: createRecordingAudioService(clock),
    i18n: createTranslator({ locale: "en", catalogues }),
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup,
    patient: () => undefined,
    sendAction: (action) => {
      sent.push(action);
    },
    logEvent: (entry) => {
      logged.push(entry);
    },
    reportStatus: (status) => {
      reported.push(status);
    },
    commands: { subscribe: () => () => undefined },
  };
  return { context, sent, reported, logged };
}

describe("defineDevice", () => {
  it("infers the setup and status types of the definition and returns the registry form", () => {
    expectTypeOf(testDevice).toEqualTypeOf<AnyDeviceDefinition>();
    expect(testDevice.manifest).toBe(MANIFEST);
    expect(testDevice.setupProfiles).toEqual({ factory: { volume: 5 } });
    expect(testDevice.setupProfileSchema).toBe(SetupSchema);
    expect(testDevice.statusSchema).toBe(StatusSchema);
    expect(testDevice.commandSchema).toBe(DEVICE_COMMAND_SCHEMAS["monitor-l15"]);
  });

  it("creates an instance from a context and exposes its status as a signal", () => {
    factorySpy.mockClear();
    const { context, sent, reported } = createTestContext({ volume: 5 });
    const instance = testDevice.createDevice(context);
    expect(instance.status()).toEqual({ powered: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.type).toBe("powerChanged");
    expect(reported).toEqual([{ powered: false }]);
    expect(factorySpy).toHaveBeenCalledWith({ volume: 5 });
    instance.dispose();
  });

  it("passes the other context fields through to the typed factory unchanged", () => {
    const received: DeviceContext<Setup>[] = [];
    const device = defineDevice({
      ...typedDefinition,
      createDevice: (context) => {
        received.push(context);
        return {
          View: emptyView,
          status: (): Status => ({ powered: true }),
          dispose: noop,
        };
      },
    });
    const { context } = createTestContext({ volume: 2 });
    device.createDevice(context);
    expect(received[0]?.clock).toBe(context.clock);
    expect(received[0]?.rng).toBe(context.rng);
    expect(received[0]?.audio).toBe(context.audio);
    expect(received[0]?.i18n).toBe(context.i18n);
    expect(received[0]?.patient).toBe(context.patient);
    expect(received[0]?.sendAction).toBe(context.sendAction);
    expect(received[0]?.logEvent).toBe(context.logEvent);
    expect(received[0]?.reportStatus).toBe(context.reportStatus);
    expect(received[0]?.commands).not.toBe(context.commands);
  });

  it("validates the profile before a descriptor predicate or a derived value reads it", () => {
    const device = defineDevice({
      ...typedDefinition,
      setupFields: [
        {
          path: "volume",
          group: "volume",
          control: "number",
          labelKey: "common.app.name",
          frequency: "common",
          applies: "immediately",
          requirementId: "L15-SET-001",
          enabledWhen: (profile): boolean => profile.volume > 0,
        },
      ],
      derivedSetupValues: [
        {
          id: "loud",
          labelKey: "common.app.name",
          fromPaths: ["volume"],
          compute: (profile): string => (profile.volume > 3 ? "loud" : "quiet"),
          shortcuts: (profile): readonly DerivedSetupShortcut[] =>
            profile.volume >= 0 ? [{ value: "loud", changes: [{ path: "volume", value: 8 }] }] : [],
        },
      ],
    });
    const field = device.setupFields[0];
    const derived = device.derivedSetupValues[0];
    expect(field).toBeDefined();
    expect(derived).toBeDefined();
    expect(field?.enabledWhen?.({ volume: 4 })).toBe(true);
    expect(field?.enabledWhen?.({ volume: 0 })).toBe(false);
    expect(() => field?.enabledWhen?.({ volume: "no" })).toThrow(ContractError);
    expect(derived?.compute({ volume: 5 })).toBe("loud");
    expect(derived?.shortcuts({ volume: 1 })).toEqual([
      { value: "loud", changes: [{ path: "volume", value: 8 }] },
    ]);
  });

  it("passes the setup label lookups through and leaves them absent when the device has none", () => {
    const lookups: SetupLabelLookups = {
      option: (path, value) => (path === "volume" && value === 5 ? "common.app.name" : undefined),
      group: () => "common.app.name",
      derivedResult: () => undefined,
    };
    const labelled = defineDevice({ ...typedDefinition, setupLabels: lookups });
    expect(labelled.setupLabels).toBe(lookups);
    expect(labelled.setupLabels?.option("volume", 5)).toBe("common.app.name");
    expect(labelled.setupLabels?.option("volume", 6)).toBeUndefined();
    expect("setupLabels" in testDevice).toBe(false);
  });

  it("passes the ECG lead description through and leaves it absent when the device has none", () => {
    const ecgLeads: EcgLeadsDescription = {
      offeredLeads: { none: [], limb3: ["I"], limb5: ["I", "II"], twelveLead: ["I", "II"] },
      electrodesOfLeads: [{ lead: "I", electrodes: ["RA", "LA"] }],
    };
    const described = defineDevice({ ...typedDefinition, ecgLeads });
    expect(described.ecgLeads).toBe(ecgLeads);
    expect("ecgLeads" in testDevice).toBe(false);
  });

  it("passes the battery slot label keys through and leaves them absent when the device has none", () => {
    const batterySlotLabelKeys = { slot1: "common.app.name" } as const;
    const labelled = defineDevice({ ...typedDefinition, batterySlotLabelKeys });
    expect(labelled.batterySlotLabelKeys).toBe(batterySlotLabelKeys);
    expect("batterySlotLabelKeys" in testDevice).toBe(false);
  });

  it("FD-04 passes the profile hint key through and leaves it absent when the device has none", () => {
    const hinted = defineDevice({ ...typedDefinition, profileHintKey: "common.app.name" });
    expect(hinted.profileHintKey).toBe("common.app.name");
    expect("profileHintKey" in testDevice).toBe(false);
  });

  it("lets a device subscribe to the commands of the host and stop listening", () => {
    const listeners: DeviceCommandListener[] = [];
    const { context } = createTestContext({ volume: 2 });
    const commands: DeviceCommands = {
      subscribe: (listener) => {
        listeners.push(listener);
        return () => {
          listeners.splice(listeners.indexOf(listener), 1);
        };
      },
    };
    const received: DeviceCommand[] = [];
    const device = defineDevice({
      ...typedDefinition,
      createDevice: (deviceContext) => {
        const stop = deviceContext.commands.subscribe((command) => {
          received.push(command);
        });
        return { View: emptyView, status: (): Status => ({ powered: true }), dispose: stop };
      },
    });

    const instance = device.createDevice({ ...context, commands });
    listeners.forEach((listener) => {
      listener({ type: "setAuxPower", on: true });
    });
    expect(received).toEqual([{ type: "setAuxPower", on: true }]);
    instance.dispose();
    expect(listeners).toEqual([]);
    expectTypeOf<Parameters<DeviceCommandListener>[0]>().toEqualTypeOf<DeviceCommand>();
  });

  it("hands the device the commands of its model, validated with the command schema", () => {
    const listeners: DeviceCommandListener<unknown>[] = [];
    const { context } = createTestContext({ volume: 2 });
    const commands: DeviceCommands<unknown> = {
      subscribe: (listener) => {
        listeners.push(listener);
        return () => undefined;
      },
    };
    const received: DeviceCommand[] = [];
    const device = defineDevice({
      ...typedDefinition,
      createDevice: (deviceContext) => {
        deviceContext.commands.subscribe((command) => {
          received.push(command);
        });
        return { View: emptyView, status: (): Status => ({ powered: true }), dispose: noop };
      },
    });

    device.createDevice({ ...context, commands });
    const apply = {
      type: "applySetupProfile",
      profileId: "factory",
      profile: monitorL15FactoryProfile,
    };
    listeners.forEach((listener) => {
      listener(apply);
    });

    expect(received).toEqual([apply]);
  });

  it("refuses a command that does not match the command schema of the model", () => {
    const listeners: DeviceCommandListener<unknown>[] = [];
    const { context } = createTestContext({ volume: 2 });
    const commands: DeviceCommands<unknown> = {
      subscribe: (listener) => {
        listeners.push(listener);
        return () => undefined;
      },
    };
    const received: DeviceCommand[] = [];
    const device = defineDevice({
      ...typedDefinition,
      createDevice: (deviceContext) => {
        deviceContext.commands.subscribe((command) => {
          received.push(command);
        });
        return { View: emptyView, status: (): Status => ({ powered: true }), dispose: noop };
      },
    });

    device.createDevice({ ...context, commands });

    for (const invalid of [
      { type: "applySetupProfile", profileId: "factory" },
      { type: "setAuxPower", on: "yes" },
      "setAuxPower",
    ]) {
      expect(() => {
        listeners.forEach((listener) => {
          listener(invalid);
        });
      }).toThrow(expect.objectContaining({ code: "INVALID_COMMAND" }));
    }
    expect(received).toEqual([]);
  });

  it("rejects a setup profile that does not match the schema before the factory runs", () => {
    factorySpy.mockClear();
    const { context } = createTestContext({ volume: 11 });
    expect(() => testDevice.createDevice(context)).toThrow(ContractError);
    expect(() => testDevice.createDevice(context)).toThrow(
      expect.objectContaining({ code: "INVALID_SETUP" }),
    );
    expect(factorySpy).not.toHaveBeenCalled();
  });

  it("rejects a setup profile of the wrong type", () => {
    const { context } = createTestContext("not an object");
    expect(() => testDevice.createDevice(context)).toThrow(ContractError);
  });

  it("gives devices a clock, rng, audio, translator and a patient signal", () => {
    const { context } = createTestContext({ volume: 0 });
    expect(context.clock.now()).toBe(0);
    expect(context.rng.next()).toBeGreaterThanOrEqual(0);
    expect(context.audio.isUnlocked).toBe(false);
    expect(context.i18n.locale).toBe("en");
    expect(context.patient()).toBeUndefined();
  });

  it("declares ReadonlySignal as Solid's Accessor", () => {
    const [value] = createSignal(1);
    const signal: ReadonlySignal<number> = value;
    expect(signal()).toBe(1);
    expectTypeOf<ReadonlySignal<string>>().toEqualTypeOf<() => string>();
  });
});

describe("AnyDeviceDefinition", () => {
  it("holds definitions of different setup and status types in one registry without any", () => {
    const otherDevice = defineDevice({
      manifest: { ...MANIFEST, kind: "pump" },
      setupProfileSchema: z.string(),
      setupProfiles: { factory: "x" },
      statusSchema: z.number(),
      commandSchema: z.string(),
      setupFields: [],
      derivedSetupValues: [],
      createDevice: () => ({
        View: emptyView,
        status: (): number => 1,
        dispose: noop,
      }),
    });
    const registry = [testDevice, otherDevice] as const satisfies readonly AnyDeviceDefinition[];
    expect(registry.map((definition) => definition.manifest.kind)).toEqual(["monitor", "pump"]);
  });

  it("validates the factory profile of every registered device with its own schema", () => {
    const registry: readonly AnyDeviceDefinition[] = [testDevice];
    for (const definition of registry) {
      expect(definition.setupProfileSchema.parse(definition.setupProfiles["factory"])).toEqual({
        volume: 5,
      });
      expect(() => definition.setupProfileSchema.parse({ volume: 11 })).toThrow();
    }
  });

  it("keeps the manifest fields of the contract", () => {
    expect(testDevice.manifest).toEqual({
      id: "monitor-l15",
      kind: "monitor",
      titleKey: "common.app.name",
      stage: { width: 1920, height: 1080 },
      parameters: ["hr", "spo2"],
      actions: ["powerChanged"],
    });
  });
});

describe("defineDevice of a device without art", () => {
  /** A definition of the generic monitor with the stages of a screen: no layout, no art, no hotspot. */
  function screenDefinition(manifest: DeviceManifest): AnyDeviceDefinition {
    return defineDevice({
      manifest,
      setupProfileSchema: SetupSchema,
      setupProfiles: { factory: { volume: 5 } },
      statusSchema: StatusSchema,
      commandSchema: DEVICE_COMMAND_SCHEMAS["monitor-g1"],
      setupFields: [],
      derivedSetupValues: [],
      createDevice: () => {
        const [status] = createSignal<Status>({ powered: true });
        return { View: emptyView, status, dispose: noop };
      },
    });
  }

  const SCREEN_MANIFEST: DeviceManifest = {
    id: "monitor-g1",
    kind: "monitor",
    titleKey: "common.app.name",
    stage: { width: 1280, height: 720 },
    portraitStage: { width: 390, height: 844 },
    parameters: ["hr"],
    actions: ["powerChanged"],
  };

  it("G1-STG-001 accepts a manifest with a portrait stage and keeps both stages", () => {
    const definition = screenDefinition(SCREEN_MANIFEST);
    expect(definition.manifest.stage).toEqual({ width: 1280, height: 720 });
    expect(definition.manifest.portraitStage).toEqual({ width: 390, height: 844 });
  });

  it("accepts a manifest without a portrait stage: the stage stays the only one", () => {
    const definition = screenDefinition({
      id: "monitor-g1",
      kind: "monitor",
      titleKey: "common.app.name",
      stage: { width: 1280, height: 720 },
      parameters: ["hr"],
      actions: ["powerChanged"],
    });
    expect(definition.manifest.portraitStage).toBeUndefined();
    expect(definition.manifest.stage).toEqual({ width: 1280, height: 720 });
  });

  it("G1-STG-001 creates a device of a definition that has no layout, no art and no hotspots", () => {
    const definition = screenDefinition(SCREEN_MANIFEST);
    const instance = definition.createDevice(createTestContext({ volume: 5 }).context);
    expect(instance.status()).toEqual({ powered: true });
    instance.dispose();
  });
});
