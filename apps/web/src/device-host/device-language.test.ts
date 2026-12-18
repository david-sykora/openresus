import { createRoot, createSignal } from "solid-js";
import { describe, expect, it } from "vitest";

import type { DeviceCommands } from "@openresus/device-sdk";

import { createDeviceLanguage } from "./device-language.js";

/** A source of commands that a test pushes into. */
interface FakeCommands {
  readonly source: DeviceCommands<unknown>;
  readonly push: (command: unknown) => void;
}

function fakeCommands(): FakeCommands {
  const listeners = new Set<(command: unknown) => void>();
  return {
    source: {
      subscribe: (listener): (() => void) => {
        listeners.add(listener);
        return (): void => {
          listeners.delete(listener);
        };
      },
    },
    push: (command): void => {
      for (const listener of listeners) {
        listener(command);
      }
    },
  };
}

const APPLY_UK = {
  type: "applySetupProfile",
  profileId: "custom-uk",
  profile: { general: { language: "uk" } },
} as const;

const APPLY_C3_UK = {
  type: "applySetupProfile",
  profileId: "custom-c3",
  profile: { system: { language: "uk" } },
} as const;

/** A device language in a root of its own, with the status and the commands a test drives. */
interface Rig {
  readonly language: ReturnType<typeof createDeviceLanguage<unknown>>;
  readonly setStatus: (status: unknown) => void;
  readonly push: (command: unknown) => void;
  readonly dispose: () => void;
}

function rigOf(
  initial: string,
  builtIn: Readonly<Record<string, unknown>>,
  withoutField?: string,
): Rig {
  return createRoot((dispose): Rig => {
    const { source, push } = fakeCommands();
    const [status, setStatus] = createSignal<unknown>({ setupProfileId: "factory" });
    const language = createDeviceLanguage(initial, source, withoutField);
    language.follow(status, builtIn);
    language.commands.subscribe(() => undefined);
    return { language, setStatus, push, dispose };
  });
}

describe("the language of a device follows the profile in force", () => {
  it("OQ-2601 a model whose profiles have no language field keeps the language of the participant's UI when a profile is applied", () => {
    const rig = rigOf("uk", { factory: {}, custom: {} }, "uk");
    expect(rig.language.translator.locale).toBe("uk");
    rig.push({ type: "applySetupProfile", profileId: "custom", profile: {} });
    rig.setStatus({ setupProfileId: "custom" });
    expect(rig.language.translator.locale).toBe("uk");
    rig.setStatus({ setupProfileId: "factory" });
    expect(rig.language.translator.locale).toBe("uk");
    rig.dispose();
  });

  it("OQ-2601 a profile with a language field still wins over the language of the participant's UI", () => {
    const rig = rigOf("uk", {}, "uk");
    rig.push({ ...APPLY_UK, profile: { general: { language: "cs" } } });
    rig.setStatus({ setupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("cs");
    rig.dispose();
  });

  it("starts in the language of the profile the device is created with", () => {
    const rig = rigOf("cs", {});
    expect(rig.language.translator.locale).toBe("cs");
    rig.dispose();
  });

  it("L15-SET-014 takes a Ukrainian profile at the next power-on, not when it is applied", () => {
    const rig = rigOf("en", {});
    rig.push(APPLY_UK);
    // The profile waits: the status still names the active profile.
    rig.setStatus({ setupProfileId: "factory", pendingSetupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("en");
    // The next power-on takes it into force.
    rig.setStatus({ setupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("uk");
    rig.dispose();
  });

  it("C3-SET-010 reads system.language of a MonitorC3 profile and goes back with the next profile", () => {
    const rig = rigOf("en", { factory: { system: { language: "en" } } });
    rig.push(APPLY_C3_UK);
    rig.setStatus({ setupProfileId: "custom-c3" });
    expect(rig.language.translator.locale).toBe("uk");
    rig.setStatus({ setupProfileId: "factory" });
    expect(rig.language.translator.locale).toBe("en");
    rig.dispose();
  });

  it("L15-SET-014 C3-SET-010 the same id re-applied with another language while on keeps the language until the next power-on", () => {
    const rig = rigOf("en", {});
    rig.push(APPLY_UK);
    rig.setStatus({ setupProfileId: "factory", pendingSetupProfileId: "custom-uk" });
    rig.setStatus({ setupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("uk");
    // The profile in force is re-applied with Czech: it waits, the screen stays Ukrainian.
    rig.push({ ...APPLY_UK, profile: { general: { language: "cs" } } });
    rig.setStatus({ setupProfileId: "custom-uk", pendingSetupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("uk");
    rig.setStatus({
      setupProfileId: "custom-uk",
      pendingSetupProfileId: "custom-uk",
      powered: true,
    });
    expect(rig.language.translator.locale).toBe("uk");
    // The next power-on takes it: nothing waits any more and the id did not change.
    rig.setStatus({ setupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("cs");
    rig.dispose();
  });

  it("L15-SET-014 C3-SET-010 X in force re-applied and then Y applied before a power-on keeps the language until then", () => {
    const rig = rigOf("en", {});
    rig.push(APPLY_UK);
    rig.setStatus({ setupProfileId: "factory", pendingSetupProfileId: "custom-uk" });
    rig.setStatus({ setupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("uk");
    // X (in force, Ukrainian) is re-applied with Czech: it waits.
    rig.push({ ...APPLY_UK, profile: { general: { language: "cs" } } });
    rig.setStatus({ setupProfileId: "custom-uk", pendingSetupProfileId: "custom-uk" });
    expect(rig.language.translator.locale).toBe("uk");
    // Y (English) replaces X as the waiting profile before a power-on: still Ukrainian.
    rig.push({
      type: "applySetupProfile",
      profileId: "custom-y",
      profile: { general: { language: "en" } },
    });
    rig.setStatus({ setupProfileId: "custom-uk", pendingSetupProfileId: "custom-y" });
    expect(rig.language.translator.locale).toBe("uk");
    // The power-on takes Y.
    rig.setStatus({ setupProfileId: "custom-y" });
    expect(rig.language.translator.locale).toBe("en");
    rig.dispose();
  });

  it("uses the language of a built-in profile and keeps the language for a status without a known profile", () => {
    const rig = rigOf("en", { factory: { language: "en" }, "ukrainian-one": { language: "uk" } });
    rig.setStatus({ setupProfileId: "ukrainian-one" });
    expect(rig.language.translator.locale).toBe("uk");
    rig.setStatus({ setupProfileId: "unknown-id" });
    rig.setStatus("not a status");
    rig.setStatus({ setupProfileId: 5 });
    expect(rig.language.translator.locale).toBe("uk");
    rig.dispose();
  });

  it("ignores a command that is not a setup profile and unsubscribes", () => {
    createRoot((dispose) => {
      const { source, push } = fakeCommands();
      const language = createDeviceLanguage("en", source);
      const received: unknown[] = [];
      const stop = language.commands.subscribe((command) => received.push(command));
      push({ type: "setAuxPower", value: true });
      push({ type: "applySetupProfile", profileId: 3 });
      stop();
      push({ type: "setAuxPower", value: false });
      expect(received).toHaveLength(2);
      dispose();
    });
  });
});
