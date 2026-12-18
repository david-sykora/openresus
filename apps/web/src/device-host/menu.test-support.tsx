import { vi } from "vitest";

import { createRecordingAudioService } from "@openresus/device-sdk";
import type {
  AudioService,
  RecordingAudioService,
  SampleOptions,
  ToneDefinition,
} from "@openresus/device-sdk";

import { renderWithCatalogues } from "../i18n/catalogues.test-support.js";
import { createHarness, joinHarness } from "../session/client-harness.test-support.js";
import { TEST_CLIENT_ID } from "../session/fixtures.test-support.js";
import { createTestDevice } from "./device.test-support.js";
import { DeviceHost } from "./DeviceHost.js";

import type { ClientHarness } from "../session/client-harness.test-support.js";
import type { TestDeviceOptions, TestDeviceProbe } from "./device.test-support.js";

/** The code of the training the menu tests run in. */
export const MENU_CODE = "AB3K9Q";

/** The audio service of a menu test: the recording double, or one whose unlock the browser refuses. */
export interface MenuAudio {
  /** What the host gets. */
  readonly service: AudioService;
  /** The recording double behind it: its volume and its calls. */
  readonly recording: RecordingAudioService;
  /** With `deferUnlock`: makes the pending `unlock()` fail now. */
  readonly refuseNow?: () => void;
}

/** What a menu test holds after it rendered the host. */
export interface RenderedMenuHost {
  readonly harness: ClientHarness;
  readonly probe: TestDeviceProbe;
  readonly audio: MenuAudio;
  readonly onChangeDevice: () => void;
  readonly onHome: () => void;
  readonly onLeave: () => void;
}

/** Options of {@link renderMenuHost}. */
export interface MenuHostOptions extends TestDeviceOptions {
  /** `?sound=off`: the host starts silent. */
  readonly silent?: boolean;
  /** The unlock of the audio service is refused by the browser. */
  readonly refuseUnlock?: boolean;
  /** The unlock stays pending until `audio.refuseNow()` makes it fail. */
  readonly deferUnlock?: boolean;
  /** Renders the host without the menu. */
  readonly withoutMenu?: boolean;
}

/** An audio service that records everything but whose `unlock()` is refused and which stays locked. */
export function refusingAudio(recording: RecordingAudioService): AudioService {
  return {
    isUnlocked: false,
    unlock: () => Promise.reject(new Error("The browser refused to start audio")),
    playTone: (definition: ToneDefinition): void => {
      recording.playTone(definition);
    },
    stopTone: (id: string): void => {
      recording.stopTone(id);
    },
    playSample: (url: string, options: SampleOptions): Promise<void> =>
      recording.playSample(url, options),
    stopSample: (id: string): void => {
      recording.stopSample(id);
    },
    setVolume: (volume: number): void => {
      recording.setVolume(volume);
    },
  };
}

/** An audio service whose `unlock()` stays pending until `refuseNow` is called, then fails; it stays locked. */
export function deferredRefusingAudio(recording: RecordingAudioService): MenuAudio {
  let reject: (reason: Error) => void = () => {
    // Replaced by the executor of the promise of `unlock()`.
  };
  const service = {
    ...refusingAudio(recording),
    unlock: (): Promise<void> =>
      new Promise<void>((_resolve, fail) => {
        reject = fail;
      }),
  };
  return {
    service,
    recording,
    refuseNow: (): void => {
      reject(new Error("The browser refused to start audio"));
    },
  };
}

/** Renders the device host with the menu on a joined client, with spies on the three actions. */
export async function renderMenuHost(options: MenuHostOptions = {}): Promise<RenderedMenuHost> {
  const harness = createHarness();
  await joinHarness(harness);
  const { definition, probe } = createTestDevice(options);
  const recording = createRecordingAudioService(harness.clock);
  const audio: MenuAudio =
    options.deferUnlock === true
      ? deferredRefusingAudio(recording)
      : {
          service: options.refuseUnlock === true ? refusingAudio(recording) : recording,
          recording,
        };
  const onChangeDevice = vi.fn();
  const onHome = vi.fn();
  const onLeave = vi.fn();
  renderWithCatalogues(() => (
    <DeviceHost
      definition={definition}
      client={harness.client}
      audio={audio.service}
      clientId={TEST_CLIENT_ID}
      logger={harness.logger}
      {...(options.silent === true ? { silent: true } : {})}
      {...(options.withoutMenu === true
        ? {}
        : { menu: { code: MENU_CODE, onChangeDevice, onHome, onLeave } })}
    />
  ));
  return {
    harness,
    probe,
    audio,
    onChangeDevice,
    onHome,
    onLeave,
  };
}
