import { createSignal } from "solid-js";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type { DeviceContext, FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import {
  DeviceInstanceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  monitorG1FactoryProfile,
} from "@openresus/protocol";
import type {
  DeviceAction,
  MonitorG1DeviceCommand,
  MonitorG1SetupProfile,
  PatientSnapshot,
} from "@openresus/protocol";

/** What the host received from the device. */
export interface TestHost {
  readonly context: DeviceContext<MonitorG1SetupProfile, MonitorG1DeviceCommand>;
  readonly clock: FakeClock;
  /** The audio service of the host; the device never calls it (G1-ECG-010). */
  readonly audio: RecordingAudioService;
  /** The statuses the device reported. */
  readonly statuses: unknown[];
  /** The actions the device sent. */
  readonly actions: DeviceAction[];
  /** How many times the device subscribed to the commands of the host. */
  readonly commandSubscriptions: () => number;
  /** Delivers a command of the server to every subscriber. */
  readonly emit: (command: MonitorG1DeviceCommand) => void;
  /** Gives the device a new patient snapshot, as the server does. */
  readonly setPatient: (snapshot: PatientSnapshot | undefined) => void;
}

/**
 * A host for tests: a fake clock, a seeded random source, a recording audio service, the lists of the statuses and actions the device reported, a count of its command
 * subscriptions and a way to deliver commands and snapshots.
 *
 * @param locale - The language of the translator of the device.
 * @returns The device context and what the device reported.
 */
export function createTestHost(locale: "en" | "cs" | "uk" = "en"): TestHost {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const [patient, setPatient] = createSignal<PatientSnapshot | undefined>(undefined);
  const statuses: unknown[] = [];
  const actions: DeviceAction[] = [];
  const listeners = new Set<(command: MonitorG1DeviceCommand) => void>();
  let subscriptions = 0;
  const context: DeviceContext<MonitorG1SetupProfile, MonitorG1DeviceCommand> = {
    clock,
    rng: createSeededRng(1),
    audio,
    i18n: createTranslator({ locale, catalogues }),
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup: monitorG1FactoryProfile,
    patient,
    sendAction: (action) => actions.push(action),
    logEvent: () => undefined,
    reportStatus: (status) => statuses.push(status),
    commands: {
      subscribe: (listener) => {
        subscriptions += 1;
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
    },
  };
  return {
    context,
    clock,
    audio,
    statuses,
    actions,
    commandSubscriptions: () => subscriptions,
    emit: (command: MonitorG1DeviceCommand): void => {
      listeners.forEach((listener) => {
        listener(command);
      });
    },
    setPatient: (snapshot: PatientSnapshot | undefined): void => {
      setPatient(snapshot);
    },
  };
}
