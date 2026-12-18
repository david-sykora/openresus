/**
 * The parts of the Web Audio API that the audio service uses, as structural
 * interfaces. A real `AudioContext` satisfies them, and tests supply a fake,
 * so no audio hardware is needed.
 *
 * @packageDocumentation
 */

/** A schedulable parameter of an audio node. */
export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  cancelScheduledValues(cancelTime: number): unknown;
}

/** A node in the audio graph. */
export interface AudioNodeLike {
  connect(destination: AudioNodeLike): unknown;
  disconnect(): void;
}

/** Amplifier node. */
export interface GainNodeLike extends AudioNodeLike {
  readonly gain: AudioParamLike;
}

/** Tone generator node. */
export interface OscillatorNodeLike extends AudioNodeLike {
  type: string;
  readonly frequency: AudioParamLike;
  start(when: number): void;
  stop(when: number): void;
}

/** Decoded audio data. */
export interface AudioBufferLike {
  /** Length in seconds. */
  readonly duration: number;
}

/** Plays a decoded buffer. */
export interface BufferSourceLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when: number): void;
  stop(when: number): void;
}

/** The audio context as the service sees it. */
export interface AudioContextLike {
  /** Audio clock in seconds. */
  readonly currentTime: number;
  readonly destination: AudioNodeLike;
  /** `running` when sound can be heard; browsers start it `suspended` until a user gesture. */
  readonly state: string;
  resume(): Promise<void>;
  createGain(): GainNodeLike;
  createOscillator(): OscillatorNodeLike;
  createBufferSource(): BufferSourceLike;
  decodeAudioData(data: ArrayBuffer): Promise<AudioBufferLike>;
}

/** Creates the audio context; called once, from a user gesture. */
export type AudioContextFactory = () => AudioContextLike;

/** Fetches the bytes of a sample file. */
export type SampleLoader = (url: string) => Promise<ArrayBuffer>;
