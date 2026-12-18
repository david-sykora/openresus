import { createSignal } from "solid-js";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type { DeviceContext, RecordingAudioService } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import type { FakeClock } from "@openresus/kernel";
import { DeviceInstanceIdSchema, FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";
import type {
  DeviceAction,
  MonitorC3DeviceCommand,
  MonitorC3SetupProfile,
  PatientSnapshot,
} from "@openresus/protocol";

/** What the host received from the device. */
export interface TestHost {
  readonly context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>;
  /** The fake clock of the device. */
  readonly clock: FakeClock;
  /** The audio service that records every call. */
  readonly audio: RecordingAudioService;
  /** Every status the device reported. */
  readonly statuses: unknown[];
  /** Every action the device sent to the server. */
  readonly actions: DeviceAction[];
  /** How many times the device subscribed to the commands of the host. */
  readonly commandSubscriptions: () => number;
  /** Delivers a command of the server to the device, as the host does after validating it. */
  readonly pushCommand: (command: MonitorC3DeviceCommand) => void;
  /** Delivers a patient snapshot of the server to the device. */
  readonly setPatient: (snapshot: PatientSnapshot) => void;
}

/**
 * A host for tests: a fake clock, a seeded random source, a recording audio service, the statuses
 * and actions the device reported, and the command channel of the server.
 *
 * @param setup - The setup profile the device starts with.
 * @returns The device context and what the device reported.
 */
export function createTestHost(setup: MonitorC3SetupProfile): TestHost {
  const clock = createFakeClock(0);
  const audio = createRecordingAudioService(clock);
  const [patient, setPatient] = createSignal<PatientSnapshot | undefined>(undefined);
  const statuses: unknown[] = [];
  const actions: DeviceAction[] = [];
  const listeners: ((command: MonitorC3DeviceCommand) => void)[] = [];
  let subscriptions = 0;
  const context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand> = {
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
        listeners.push(listener);
        return () => {
          listeners.splice(listeners.indexOf(listener), 1);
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
    setPatient: (snapshot): void => {
      setPatient(snapshot);
    },
    pushCommand: (command): void => {
      for (const listener of [...listeners]) {
        listener(command);
      }
    },
  };
}
