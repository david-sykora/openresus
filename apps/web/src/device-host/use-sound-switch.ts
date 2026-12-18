import { createSignal } from "solid-js";

import type { AudioService } from "@openresus/device-sdk";

import { unlockErrorCode } from "./unlock-error.js";

import type { SessionLogger } from "../session/session-logger.js";
import type { Accessor } from "solid-js";

/** The master volume of the page's audio service while the sound is off (DM-06). */
export const SOUND_OFF_VOLUME = 0;

/** The master volume while the sound is on: the default of the audio service (DM-06). */
export const SOUND_ON_VOLUME = 1;

/** What {@link createSoundSwitch} needs. */
export interface SoundSwitchOptions {
  /** The audio service of the device page. */
  readonly audio: AudioService;
  /** Receives the entry for an unlock the browser refused. */
  readonly logger: SessionLogger;
  /** Whether the sound starts on; `false` for `?sound=off` (DM-07). */
  readonly initiallyOn: boolean;
}

/** The sound state of a device page and the one action that changes it (DM-06, DM-07). */
export interface SoundSwitch {
  /** Whether the sound is on: the switch of the menu and the text "Sound off" follow it. */
  readonly on: Accessor<boolean>;
  /** Whether the page shows the hint that a click enables the sound: on, and the service still locked. */
  readonly hintWanted: Accessor<boolean>;
  /**
   * Turns the sound off (volume 0) or on (volume 1). Turning it on inside a user gesture also
   * unlocks a locked service; a refused unlock is logged, the sound stays on and the hint returns.
   */
  readonly toggle: () => void;
}

/**
 * The sound switch of a device page (DM-06, DM-07). The state is not stored: a new page starts with
 * the sound on, or off with `?sound=off`.
 *
 * @param options - The audio service, the logger and the start state.
 */
export function createSoundSwitch(options: SoundSwitchOptions): SoundSwitch {
  const { audio, logger } = options;
  const [on, setOn] = createSignal(options.initiallyOn);
  const [hintWanted, setHintWanted] = createSignal(options.initiallyOn);

  const turnOn = (): void => {
    audio.setVolume(SOUND_ON_VOLUME);
    setOn(true);
    setHintWanted(false);
    if (audio.isUnlocked) {
      return;
    }
    audio.unlock().catch((error: unknown) => {
      // The browser refused to start audio: it is logged, the switch stays on and the hint asks
      // for the next gesture, which the hint itself turns into a new attempt. A refusal that comes
      // after the sound was turned off again shows no hint (DM-07).
      logger.warn("Audio could not be unlocked", { code: unlockErrorCode(error) });
      if (on()) {
        setHintWanted(true);
      }
    });
  };

  const turnOff = (): void => {
    audio.setVolume(SOUND_OFF_VOLUME);
    setOn(false);
    setHintWanted(false);
  };

  return {
    on,
    hintWanted,
    toggle: (): void => {
      if (on()) {
        turnOff();
      } else {
        turnOn();
      }
    },
  };
}
