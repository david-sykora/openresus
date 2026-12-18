import type { DeviceContext } from "@openresus/device-sdk";
import type { MonitorC3DeviceCommand, MonitorC3SetupProfile } from "@openresus/protocol";

import { createSoundEngine } from "./sound/tone-engine.js";

import type { monitorC3Machine } from "./machine/index.js";
import type { SoundId, SoundStatus } from "./sound/sound-status.js";
import type { Actor } from "xstate";

/** The machine of MonitorC3 as it runs. */
export type MonitorC3Actor = Actor<typeof monitorC3Machine>;

/**
 * Connects the sound effects of the machine to the audio service of the host: tones and voice
 * prompts play at the gain the machine computed, in the language of the setup in force (C3-SND-001,
 * C3-SND-022). The host unlocks the audio output with a user gesture (C3-SND-017). Call it before
 * the machine starts.
 *
 * @param actor - The machine.
 * @param context - What the host gives the device.
 * @param soundStatus - The status of a sound; the manifest `SOUND_STATUS` when omitted (FD-02).
 */
export function startSoundService(
  actor: MonitorC3Actor,
  context: DeviceContext<MonitorC3SetupProfile, MonitorC3DeviceCommand>,
  soundStatus?: (id: SoundId) => SoundStatus,
): void {
  const engine = createSoundEngine({
    ...(soundStatus === undefined ? {} : { status: soundStatus }),
    audio: context.audio,
    locale: () => actor.getSnapshot().context.setup.system.language,
  });
  actor.on("playTone", (effect) => {
    engine.handle(effect);
  });
  actor.on("stopTone", (effect) => {
    engine.handle(effect);
  });
  actor.on("playVoice", (effect) => {
    engine.handle(effect);
  });
  actor.on("stopVoice", (effect) => {
    engine.handle(effect);
  });
}
