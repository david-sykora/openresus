import type { SoundVolume } from "./gain.js";
import type { SoundId } from "./sound-status.js";
import type { VoiceRequest } from "./voice-queue.js";

export type { SoundId } from "./sound-status.js";

/**
 * The one port through which the machine asks for sounds (D3-PWR-010, D3-PWR-019, D3-PWR-025,
 * D3-PWR-031, D3-CTL-025). The sound engine implements it (`createSoundEngine`); tests wire a
 * recording port.
 */
export interface SoundPort {
  /**
   * Starts the sound `id` at a volume: a step from 0 to 10 or `High`, `Med`, `Low` (D3-SND-018);
   * without a volume the device maximum.
   */
  readonly play: (id: SoundId, volume?: SoundVolume) => void;
  /** Plays one `tone-pulse` at the pitch of the displayed SpO2 at a volume; no value, no tone (D3-SND-015). */
  readonly playPulse: (spo2: number | undefined, volume: SoundVolume) => void;
  /** Starts `tone-charging` with the charge time in seconds as the length of its sweep (D3-SND-006, D3-MAN-030); `stop("tone-charging")` ends it at once. */
  readonly startCharging: (chargeTimeS: number, volume: SoundVolume) => void;
  /** Plays one `tone-metronome` at the voice volume; nothing while the voice prompts are off (D3-SND-017, D3-CPR-003). */
  readonly playMetronome: () => void;
  /** Stops the sound `id` if it plays. */
  readonly stop: (id: SoundId) => void;
  /** Stops every sound at once (the end of the switch-off delay, a loss of power). */
  readonly stopAll: () => void;
  /** Plans a voice prompt of the AED mode: it takes its slot at once or waits in the queue; `trigger` is the AED state that justifies it (D3-SND-025, D3-SND-026). */
  readonly speak: (request: VoiceRequest) => void;
  /** Clears the voice queue and ends the slot at once (leaving AED mode, D3-SND-026). */
  readonly clearVoices: () => void;
}

/** A port that does nothing: the device is wired to it when no sound engine is given (tests, hosts without audio). */
export const SILENT_SOUND_PORT: SoundPort = {
  play: (): void => undefined,
  playPulse: (): void => undefined,
  startCharging: (): void => undefined,
  playMetronome: (): void => undefined,
  stop: (): void => undefined,
  stopAll: (): void => undefined,
  speak: (): void => undefined,
  clearVoices: (): void => undefined,
};
