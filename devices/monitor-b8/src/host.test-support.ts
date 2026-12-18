import { createSignal } from "solid-js";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type { DeviceContext, FakeClock, RecordingAudioService } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import { createFakeWallClock } from "@openresus/kernel";
import type { WallClock } from "@openresus/kernel";
import {
  DeviceInstanceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  SetupProfileIdSchema,
  monitorB8FactoryProfile,
} from "@openresus/protocol";
import type {
  MonitorB8DeviceCommand,
  MonitorB8SetupProfile,
  PatientSnapshot,
} from "@openresus/protocol";

/** The ids of the built-in profiles the tests apply. */
export const ALARM_TRAINING_ID = SetupProfileIdSchema.parse("alarm-training");
export const ALS_TRAINING_ID = SetupProfileIdSchema.parse("als-training");

/** What the host received from the device. */
export interface TestHost {
  readonly context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand>;
  readonly clock: FakeClock;
  /** The wall clock: it starts at midnight in the time zone of the tests and runs with the clock. */
  readonly wallClock: WallClock;
  readonly audio: RecordingAudioService;
  readonly statuses: unknown[];
  /** The actions the device sent. */
  readonly actions: unknown[];
  /** How many times the device subscribed to the commands of the host. */
  readonly commandSubscriptions: () => number;
  /** Delivers a command of the server to every subscriber. */
  readonly emit: (command: MonitorB8DeviceCommand) => void;
  /** Gives the device a new patient snapshot, as the server does. */
  readonly setPatient: (snapshot: PatientSnapshot | undefined) => void;
}

/**
 * A host for tests: a fake clock, a seeded random source, a recording audio service, the list of the
 * statuses and actions the device reported, a count of its command subscriptions and a way to
 * deliver commands.
 *
 * @param setup - The setup profile the device starts with; the factory profile by default.
 * @returns The device context and what the device reported.
 */
export function createTestHost(setup: MonitorB8SetupProfile = monitorB8FactoryProfile): TestHost {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const [patient, setPatient] = createSignal<PatientSnapshot | undefined>(undefined);
  const statuses: unknown[] = [];
  const actions: unknown[] = [];
  const listeners = new Set<(command: MonitorB8DeviceCommand) => void>();
  let subscriptions = 0;
  const context: DeviceContext<MonitorB8SetupProfile, MonitorB8DeviceCommand> = {
    clock,
    rng: createSeededRng(1),
    audio,
    i18n: createTranslator({ locale: "en", catalogues }),
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup,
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
    wallClock: createFakeWallClock(clock, 0),
    audio,
    statuses,
    actions,
    commandSubscriptions: () => subscriptions,
    emit: (command: MonitorB8DeviceCommand): void => {
      listeners.forEach((listener) => {
        listener(command);
      });
    },
    setPatient: (snapshot: PatientSnapshot | undefined): void => {
      setPatient(snapshot);
    },
  };
}
