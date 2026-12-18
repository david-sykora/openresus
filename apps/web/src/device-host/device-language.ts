import { createEffect, createSignal } from "solid-js";

import type { DeviceCommands } from "@openresus/device-sdk";
import { catalogues } from "@openresus/i18n";
import type { Translator } from "@openresus/i18n";

import { createReactiveTranslator } from "../i18n/reactive-translator.js";
import { resolveDeviceLocale } from "./device-locale.js";

import type { Accessor } from "solid-js";

/** What {@link createDeviceLanguage} gives the host. */
export interface DeviceLanguage<TCommand> {
  /** The translator of the device: it follows the language in force. */
  readonly translator: Translator;
  /** The commands of the server; the host sees each `applySetupProfile` on its way to the device. */
  readonly commands: DeviceCommands<TCommand>;
  /**
   * Makes the translator follow the setup profile that is in force: when the status of the device
   * names another active profile, the language of that profile is taken (C3-SET-010, L15-SET-014).
   * The language of a profile that is applied while the device is on waits, because the status
   * names the new profile only when the device has taken it into force at its next power-on
   * (MS07, TOP15, PW33). Call it in a reactive owner.
   *
   * @param status - The status of the device, read as unknown data.
   * @param builtIn - The built-in setup profiles of the definition by ID.
   */
  readonly follow: (status: Accessor<unknown>, builtIn: Readonly<Record<string, unknown>>) => void;
}

/** A string field of a status, `undefined` for a status without it. */
function stringFieldOf(status: unknown, field: string): string | undefined {
  if (typeof status === "object" && status !== null) {
    const value: unknown = new Map(Object.entries(status)).get(field);
    return typeof value === "string" ? value : undefined;
  }
  return undefined;
}

/** An `applySetupProfile` command: the id of the profile and its values, read as unknown data. */
interface AppliedProfile {
  readonly id: string;
  readonly profile: unknown;
}

/** The `applySetupProfile` a command is, `undefined` for any other command. */
function appliedProfileOf(command: unknown): AppliedProfile | undefined {
  if (
    typeof command === "object" &&
    command !== null &&
    "type" in command &&
    command.type === "applySetupProfile" &&
    "profileId" in command &&
    typeof command.profileId === "string" &&
    "profile" in command
  ) {
    return { id: command.profileId, profile: command.profile };
  }
  return undefined;
}

/**
 * The language of one device: a translator that starts in the language of the
 * profile the device was created with and follows the profile in force, and the commands of the
 * server with the language of every applied profile noted on the way.
 *
 * @param initial - The language of the profile the device starts with.
 * @param source - The commands of the client.
 * @param withoutField - The language of a profile that has no language field (OQ-2601): the
 *   participant's UI language; English by default.
 */
export function createDeviceLanguage<TCommand>(
  initial: string,
  source: DeviceCommands<TCommand>,
  withoutField?: string,
): DeviceLanguage<TCommand> {
  const available = Object.keys(catalogues);
  const [locale, setLocale] = createSignal(initial);
  const applied = new Map<string, string>();
  return {
    translator: createReactiveTranslator(locale, () => catalogues),
    commands: {
      subscribe: (listener) =>
        source.subscribe((command) => {
          const profile = appliedProfileOf(command);
          if (profile !== undefined) {
            applied.set(profile.id, resolveDeviceLocale(profile.profile, available, withoutField));
          }
          listener(command);
        }),
    },
    follow: (status, builtIn): void => {
      // What the last status said: the active profile and the profile waiting for the next power-on.
      let active: string | undefined;
      let pending: string | undefined;
      createEffect((): void => {
        const nextActive = stringFieldOf(status(), "setupProfileId");
        const nextPending = stringFieldOf(status(), "pendingSetupProfileId");
        const waitedFor = pending;
        const before = active;
        active = nextActive;
        pending = nextPending;
        // A profile that waited has been taken into force when nothing waits any more: its language
        // is taken then, also when it has the id of the profile that was in force (MS07, TOP15, PW33).
        // A profile that is only waiting changes nothing: the machine still runs the old setup.
        const taken = waitedFor !== undefined && nextPending === undefined ? waitedFor : undefined;
        const id = taken ?? (nextActive !== before ? nextActive : undefined);
        if (id === undefined) {
          return;
        }
        const own = new Map(Object.entries(builtIn)).get(id);
        const next =
          applied.get(id) ??
          (own === undefined ? undefined : resolveDeviceLocale(own, available, withoutField));
        if (next !== undefined) {
          setLocale(next);
        }
      });
    },
  };
}
