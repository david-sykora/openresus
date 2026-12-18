/** Waveform of a tone's oscillators. */
export type ToneWaveform = "sine" | "square";

/**
 * A sounding piece of a tone: the frequency moves linearly from `startHz` to
 * `endHz` over `durationMs`. Equal frequencies give a steady tone.
 */
export interface ToneBurst {
  readonly type: "tone";
  /** Frequency at the start of the burst in Hz, greater than 0. */
  readonly startHz: number;
  /** Frequency at the end of the burst in Hz, greater than 0. */
  readonly endHz: number;
  /** Length of the burst in milliseconds, greater than 0. */
  readonly durationMs: number;
}

/** A silent piece of a tone (the "off" part of a pulse). */
export interface ToneSilence {
  readonly type: "silence";
  /** Length of the silence in milliseconds, greater than 0. */
  readonly durationMs: number;
}

/** One piece of a tone pass: a burst or a silence. */
export type ToneSegment = ToneBurst | ToneSilence;

/**
 * A component that sounds together with the fundamental at a fixed frequency
 * (a harmonic), with a gain relative to the fundamental's gain of 1.
 */
export interface TonePartial {
  /** Absolute frequency of the partial in Hz, greater than 0. */
  readonly frequencyHz: number;
  /** Gain relative to the fundamental (1), at least 0. */
  readonly gain: number;
}

/**
 * Number of passes a tone plays: a positive integer, or `"continuous"` to play
 * until it is stopped.
 */
export type ToneRepeat = number | "continuous";

/**
 * A synthesised tone. One pass plays `segments` in order (bursts and silences);
 * the pass repeats `repeat` times. On and off times of a pulsed tone are a
 * burst followed by a silence.
 */
export interface ToneDefinition {
  /** Stable ID; playing a tone again with the same ID restarts it, and the ID stops it. */
  readonly id: string;
  /** The pieces of one pass, in order; at least one burst. */
  readonly segments: readonly ToneSegment[];
  /** Waveform of all oscillators; defaults to `sine`. */
  readonly waveform?: ToneWaveform;
  /** Further fixed-frequency components of every burst. */
  readonly partials?: readonly TonePartial[];
  /** Level of the whole tone from 0 to 1 before the service volume; defaults to 1. */
  readonly gain?: number;
  /** Number of passes, or `"continuous"`. */
  readonly repeat: ToneRepeat;
}

/** Options of {@link AudioService.playSample}. */
export interface SampleOptions {
  /** Stable ID; playing a sample again with the same ID restarts it, and the ID stops it. */
  readonly id: string;
  /** Level from 0 to 1 before the service volume; defaults to 1. */
  readonly volume?: number;
  /** Repeat the sample until it is stopped; defaults to false. */
  readonly loop?: boolean;
}

/**
 * Sound output of a device. Tones are synthesised from definitions; samples are
 * recorded files. All scheduling uses the injected clock (L15-SND-007).
 *
 * Playing is ignored until the service is unlocked by a user gesture, except a continuous tone,
 * which starts with the unlock unless it was stopped or replaced before.
 */
export interface AudioService {
  /** True when the service is unlocked and can make sound. */
  readonly isUnlocked: boolean;

  /**
   * Unlocks audio output. Call it from a user gesture (click, key press);
   * browsers refuse sound before that.
   *
   * @throws {AudioError} `CONTEXT_UNAVAILABLE` when no audio context can be created.
   */
  unlock(): Promise<void>;

  /**
   * Plays a tone; a tone with the same ID that is already playing is replaced.
   * Does nothing while locked.
   *
   * @param definition - The tone to play.
   * @throws {AudioError} `INVALID_TONE` for an invalid definition.
   */
  playTone(definition: ToneDefinition): void;

  /**
   * Stops a tone at once. Does nothing for an unknown or finished tone.
   *
   * @param id - ID of the tone.
   */
  stopTone(id: string): void;

  /**
   * Loads and plays a sample; a sample with the same ID that is already playing
   * is replaced. Does nothing while locked. Resolves when playback has started
   * (or was cancelled by {@link AudioService.stopSample} while loading).
   *
   * @param url - Location of the audio file.
   * @param options - ID, level and looping.
   * @throws {AudioError} `INVALID_SAMPLE_OPTIONS` for invalid options, `SAMPLE_LOAD_FAILED` when the file cannot be loaded or decoded.
   */
  playSample(url: string, options: SampleOptions): Promise<void>;

  /**
   * Stops a sample at once, also while it is still loading. Does nothing for an
   * unknown or finished sample.
   *
   * @param id - ID of the sample.
   */
  stopSample(id: string): void;

  /**
   * Sets the master volume.
   *
   * @param volume - Level from 0 (silent) to 1 (full).
   * @throws {AudioError} `INVALID_VOLUME` outside 0 to 1.
   */
  setVolume(volume: number): void;
}
