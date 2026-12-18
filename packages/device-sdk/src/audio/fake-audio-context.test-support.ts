import type { FakeClock } from "@openresus/kernel";

import type {
  AudioBufferLike,
  AudioContextLike,
  AudioNodeLike,
  AudioParamLike,
  BufferSourceLike,
  GainNodeLike,
  OscillatorNodeLike,
} from "./web-audio-types.js";

/** One scheduling call on a fake audio parameter. */
export interface FakeParamEvent {
  readonly kind: "set" | "ramp" | "cancel";
  readonly value: number | undefined;
  readonly time: number;
}

/** Audio parameter that records its scheduling calls. */
export class FakeAudioParam implements AudioParamLike {
  value = 1;
  readonly events: FakeParamEvent[] = [];

  setValueAtTime(value: number, startTime: number): void {
    this.events.push({ kind: "set", value, time: startTime });
  }

  linearRampToValueAtTime(value: number, endTime: number): void {
    this.events.push({ kind: "ramp", value, time: endTime });
  }

  cancelScheduledValues(cancelTime: number): void {
    this.events.push({ kind: "cancel", value: undefined, time: cancelTime });
  }
}

/** Audio node that records its connections. */
export class FakeAudioNode implements AudioNodeLike {
  connections: readonly AudioNodeLike[] = [];
  disconnectCount = 0;

  connect(destination: AudioNodeLike): AudioNodeLike {
    this.connections = [...this.connections, destination];
    return destination;
  }

  disconnect(): void {
    this.disconnectCount += 1;
    this.connections = [];
  }
}

/** Gain node of the fake context. */
export class FakeGainNode extends FakeAudioNode implements GainNodeLike {
  readonly gain = new FakeAudioParam();
}

/** Oscillator of the fake context; records when it was started and stopped. */
export class FakeOscillatorNode extends FakeAudioNode implements OscillatorNodeLike {
  type = "sine";
  readonly frequency = new FakeAudioParam();
  startedAt: number | undefined;
  stoppedAt: number | undefined;

  start(when: number): void {
    this.startedAt = when;
  }

  stop(when: number): void {
    this.stoppedAt = when;
  }
}

/** Buffer source of the fake context. */
export class FakeBufferSourceNode extends FakeAudioNode implements BufferSourceLike {
  buffer: AudioBufferLike | null = null;
  loop = false;
  startedAt: number | undefined;
  stoppedAt: number | undefined;

  start(when: number): void {
    this.startedAt = when;
  }

  stop(when: number): void {
    this.stoppedAt = when;
  }
}

/**
 * An {@link AudioContextLike} without audio output. Its audio time follows a
 * `FakeClock`, it starts `suspended` like a browser context, and it keeps every
 * node it created so tests can assert the schedule.
 */
export class FakeAudioContext implements AudioContextLike {
  state = "suspended";
  readonly destination = new FakeAudioNode();
  readonly oscillators: FakeOscillatorNode[] = [];
  readonly gains: FakeGainNode[] = [];
  readonly sources: FakeBufferSourceNode[] = [];
  resumeCount = 0;
  /** Duration in seconds of every buffer this context decodes. */
  decodedDurationSec = 1;
  /** When set, `decodeAudioData` rejects with it. */
  decodeError: Error | undefined;

  constructor(private readonly clock: FakeClock) {}

  get currentTime(): number {
    return this.clock.now() / 1000;
  }

  resume(): Promise<void> {
    this.resumeCount += 1;
    this.state = "running";
    return Promise.resolve();
  }

  createGain(): FakeGainNode {
    const node = new FakeGainNode();
    this.gains.push(node);
    return node;
  }

  createOscillator(): FakeOscillatorNode {
    const node = new FakeOscillatorNode();
    this.oscillators.push(node);
    return node;
  }

  createBufferSource(): FakeBufferSourceNode {
    const node = new FakeBufferSourceNode();
    this.sources.push(node);
    return node;
  }

  decodeAudioData(): Promise<AudioBufferLike> {
    return this.decodeError === undefined
      ? Promise.resolve({ duration: this.decodedDurationSec })
      : Promise.reject(this.decodeError);
  }
}
