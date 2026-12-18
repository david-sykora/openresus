import type { AnyDeviceDefinition, AudioService, DeviceContext } from "@openresus/device-sdk";
import { catalogues } from "@openresus/i18n";
import { createSeededRng } from "@openresus/kernel";
import { SetupProfileIdSchema } from "@openresus/protocol";
import type {
  ClientId,
  DeviceAction,
  DeviceCommand,
  EventLogEntry,
  SessionId,
} from "@openresus/protocol";

import { DeviceHostError } from "./device-host-error.js";
import { createDeviceLanguage } from "./device-language.js";
import { resolveDeviceLocale } from "./device-locale.js";

import type { SessionClient } from "../session/session-types.js";
import type { DeviceLanguage } from "./device-language.js";

/** The setup profile every device has and the host runs unless the page asks for another one. */
const FACTORY_PROFILE_ID = "factory";

/** Root of the random streams of devices; every stream is forked from it by session and client. */
const RNG_ROOT_SEED = 0;

/** What {@link createDeviceContext} puts together. */
export interface DeviceContextSources {
  /** The device to run. */
  readonly definition: AnyDeviceDefinition;
  /** The joined session client. */
  readonly client: SessionClient;
  /** The audio service of this device. */
  readonly audio: AudioService;
  /** The client ID of this tab. */
  readonly clientId: ClientId;
  /**
   * The setup profile the device starts with, by ID; `factory` when omitted.
   * The query parameter `profile` is for development and tests. A running
   * device then follows `applySetupProfile` from the server.
   */
  readonly profileId?: string;
  /**
   * The language of the participant's UI. A model whose setup profile has no language field shows
   * its screen in it (OQ-2601); the other models take the language of their profile. English when omitted.
   */
  readonly uiLocale?: string;
}

/**
 * The deterministic random source of one device in one tab: a stream forked
 * from a fixed root by the session ID and the client ID, so a reload of the same
 * tab in the same session gives the same stream.
 */
function createDeviceRng(sessionId: SessionId, clientId: ClientId): DeviceContext<unknown>["rng"] {
  return createSeededRng(RNG_ROOT_SEED).fork(sessionId).fork(clientId);
}

/**
 * Builds the {@link DeviceContext} of a device: the session clock, an
 * RNG seeded from the session and the client, the audio service, a translator
 * for the language of the setup profile, the setup profile (`factory` unless
 * a profile ID is given) and its id, the identity the server gave the device at the join,
 * the patient signal, and `sendAction`, `logEvent` and `reportStatus` through the client, which
 * validate with the protocol schemas, and the commands of the server.
 *
 * @throws {DeviceHostError} `NOT_JOINED` when the client has not joined,
 *   `MISSING_FACTORY_PROFILE` when the definition has no `factory` profile, or
 *   `UNKNOWN_SETUP_PROFILE` when it has no profile with the requested ID.
 */
export function createDeviceContext(sources: DeviceContextSources): DeviceContext<unknown> {
  return createDeviceContextWithLanguage(sources).context;
}

/** A device context and the language of the device, which the host connects to the running device. */
export interface DeviceContextWithLanguage {
  readonly context: DeviceContext<unknown>;
  readonly language: DeviceLanguage<DeviceCommand>;
}

/**
 * Like {@link createDeviceContext}, and also gives the language of the device: its translator
 * follows the setup profile in force once the host has called `language.follow` with the status of
 * the device.
 */
export function createDeviceContextWithLanguage(
  sources: DeviceContextSources,
): DeviceContextWithLanguage {
  const { definition, client, audio, clientId } = sources;
  const session = client.session();
  const deviceInstanceId = client.deviceInstanceId();
  if (session === undefined || deviceInstanceId === undefined) {
    throw new DeviceHostError("NOT_JOINED", "The session client has not joined a session");
  }
  const requestedId = sources.profileId ?? FACTORY_PROFILE_ID;
  const profileId = SetupProfileIdSchema.safeParse(requestedId);
  const setup = profileId.success
    ? new Map(Object.entries(definition.setupProfiles)).get(profileId.data)
    : undefined;
  if (!profileId.success || setup === undefined) {
    throw requestedId === FACTORY_PROFILE_ID
      ? new DeviceHostError(
          "MISSING_FACTORY_PROFILE",
          `Device ${definition.manifest.id} has no factory setup profile`,
        )
      : new DeviceHostError(
          "UNKNOWN_SETUP_PROFILE",
          `Device ${definition.manifest.id} has no setup profile ${requestedId}`,
        );
  }
  const locale = resolveDeviceLocale(setup, Object.keys(catalogues), sources.uiLocale);
  const language = createDeviceLanguage(locale, client.commands, sources.uiLocale);
  const context: DeviceContext<unknown> = {
    clock: client.clock,
    rng: createDeviceRng(session.sessionId, clientId),
    audio,
    i18n: language.translator,
    setupProfileId: profileId.data,
    deviceInstanceId,
    setup,
    patient: client.patient,
    sendAction: (action: DeviceAction): void => {
      client.sendAction(action);
    },
    logEvent: (entry: EventLogEntry): void => {
      client.logEvent(entry);
    },
    reportStatus: (status: unknown): void => {
      client.reportStatus(status);
    },
    commands: language.commands,
  };
  return { context, language };
}
