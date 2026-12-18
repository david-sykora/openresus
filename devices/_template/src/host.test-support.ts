import { createSignal } from "solid-js";

import {
  createFakeClock,
  createRecordingAudioService,
  createSeededRng,
} from "@openresus/device-sdk";
import type { DeviceContext } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";
import { DeviceInstanceIdSchema, FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";

import type { TemplateCommand } from "./command.js";
import type { SetupProfile } from "./setup-profile.js";

/** What the host received from the device. */
export interface TestHost {
  readonly context: DeviceContext<SetupProfile, TemplateCommand>;
  readonly statuses: unknown[];
  /** How many times the device subscribed to the commands of the host. */
  readonly commandSubscriptions: () => number;
}

/**
 * A host for tests: a fake clock, a seeded random source, a recording audio
 * service, a list of the statuses the device reported and a count of its command subscriptions.
 *
 * @param setup - The setup profile the device starts with.
 * @returns The device context and the reported statuses.
 */
export function createTestHost(setup: SetupProfile): TestHost {
  const clock = createFakeClock(0);
  const [patient] = createSignal(undefined);
  const statuses: unknown[] = [];
  let subscriptions = 0;
  const context: DeviceContext<SetupProfile, TemplateCommand> = {
    clock,
    rng: createSeededRng(1),
    audio: createRecordingAudioService(clock),
    i18n: createTranslator({ locale: "en", catalogues }),
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    deviceInstanceId: DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174077"),
    setup,
    patient,
    sendAction: () => undefined,
    logEvent: () => undefined,
    reportStatus: (status) => statuses.push(status),
    commands: {
      subscribe: () => {
        subscriptions += 1;
        return () => undefined;
      },
    },
  };
  return { context, statuses, commandSubscriptions: () => subscriptions };
}
