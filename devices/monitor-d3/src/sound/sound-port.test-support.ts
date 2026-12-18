import type { SoundVolume } from "./gain.js";
import type { SoundId, SoundPort } from "./sound-port.js";
import type { VoiceRequest } from "./voice-queue.js";

/** One request to play a sound with the volume it carried. */
export interface PlayRequest {
  readonly id: SoundId;
  /** The volume of the request; `undefined` when the request carried none. */
  readonly volume: SoundVolume | undefined;
}

/** One request to play the pulse tone with the SpO2 it carried. */
export interface PulseRequest {
  /** The displayed SpO2 of the request; `undefined` for no value. */
  readonly spo2: number | undefined;
  readonly volume: SoundVolume;
}

/** One request to start the charging tone with its sweep length and volume. */
export interface ChargingRequest {
  readonly chargeTimeS: number;
  readonly volume: SoundVolume;
}

/** A sound port that records every request in order, as text: `play tone-startup`, `stop <id>`, `stopAll`. */
export interface RecordingSoundPort extends SoundPort {
  /** The requests so far, oldest first. */
  readonly calls: string[];
  /** The play requests with their volumes, oldest first. */
  readonly plays: PlayRequest[];
  /** The pulse tone requests with their SpO2 and volume, oldest first. */
  readonly pulses: PulseRequest[];
  /** The requests to start `tone-charging`, oldest first. */
  readonly chargings: ChargingRequest[];
  /** The voice prompts planned, oldest first. */
  readonly voices: VoiceRequest[];
}

/**
 * A recording sound port for tests (TE-06): the boundary to the sound engine is replaced.
 *
 * @param log - The list the requests are appended to; a new one when omitted. Passing a shared list
 *   records the order of the sounds among other recorded things.
 * @returns The port and its lists.
 */
export function createRecordingSoundPort(log: string[] = []): RecordingSoundPort {
  const plays: PlayRequest[] = [];
  const pulses: PulseRequest[] = [];
  const chargings: ChargingRequest[] = [];
  const voices: VoiceRequest[] = [];
  return {
    calls: log,
    plays,
    pulses,
    chargings,
    voices,
    play: (id: SoundId, volume?: SoundVolume): void => {
      plays.push({ id, volume });
      log.push(`play ${id}`);
    },
    playPulse: (spo2: number | undefined, volume: SoundVolume): void => {
      pulses.push({ spo2, volume });
      log.push(`playPulse ${spo2 === undefined ? "none" : String(spo2)}`);
    },
    startCharging: (chargeTimeS: number, volume: SoundVolume): void => {
      chargings.push({ chargeTimeS, volume });
      log.push(`startCharging ${String(chargeTimeS)}`);
    },
    playMetronome: (): void => {
      log.push("playMetronome");
    },
    stop: (id: SoundId): void => {
      log.push(`stop ${id}`);
    },
    stopAll: (): void => {
      log.push("stopAll");
    },
    speak: (request: VoiceRequest): void => {
      voices.push(request);
      log.push(`speak ${request.id} ${request.trigger}`);
    },
    clearVoices: (): void => {
      log.push("clearVoices");
    },
  };
}
