import { Show, onCleanup, untrack } from "solid-js";
import { Dynamic } from "solid-js/web";

import type { AnyDeviceDefinition, AudioService, DeviceInstance } from "@openresus/device-sdk";
import { FixedStage } from "@openresus/device-sdk/stage";
import type { ClientId } from "@openresus/protocol";

import { useTranslator } from "../i18n/translator-context.js";
import { AudioUnlockHint } from "./AudioUnlockHint.js";
import { createDeviceContextWithLanguage } from "./device-context.js";
import styles from "./DeviceHost.module.css";
import { DeviceMenu } from "./DeviceMenu.js";
import { PORTRAIT_MENU_BAR_PX } from "./menu-bar.js";
import { titleText } from "./title-text.js";
import { InstanceTwelveLead } from "./twelve-lead-mount.js";
import { createSoundSwitch } from "./use-sound-switch.js";

import type { SessionLogger } from "../session/session-logger.js";
import type { SessionClient } from "../session/session-types.js";
import type { SoundSwitch } from "./use-sound-switch.js";
import type { Component } from "solid-js";

/** What the menu of the device page needs from the page (DM-01, ADR 0031). */
export interface DeviceHostMenu {
  /** The code of the training. */
  readonly code: string;
  /** Goes to the picker of the same training (DM-08). */
  readonly onChangeDevice: () => void;
  /** Disconnects and goes to the home page (DM-09). */
  readonly onHome: () => void;
  /** Disconnects and shows the page "Disconnected from the training" (DM-10). */
  readonly onLeave: () => void;
}

/** Props of {@link DeviceHost}. */
export interface DeviceHostProps {
  /** The device to run. */
  readonly definition: AnyDeviceDefinition;
  /** The joined session client. */
  readonly client: SessionClient;
  /** The audio service of the device. */
  readonly audio: AudioService;
  /** The client ID of this tab. */
  readonly clientId: ClientId;
  /** Receives what could not be done. */
  readonly logger: SessionLogger;
  /** The setup profile to run; the `factory` profile when omitted (OQ-276). */
  readonly profileId?: string;
  /** Keeps the master gain at 0 and hides the unlock hint (`?sound=off`, PR-07); the menu can turn the sound on (DM-07). */
  readonly silent?: boolean;
  /** Draws the menu button after the device stage (DM-01); without it the host has no menu. */
  readonly menu?: DeviceHostMenu;
}

/** What {@link startDevice} needs: the props of the host and the language of the participant's UI (OQ-2601). */
interface DeviceStart extends DeviceHostProps {
  readonly uiLocale: string;
}

/**
 * Creates the device with its context. A device that cannot be created is
 * logged and reported as `undefined`, so the page can say so.
 */
function startDevice(sources: DeviceStart): DeviceInstance<unknown> | undefined {
  try {
    const { context, language } = createDeviceContextWithLanguage({
      definition: sources.definition,
      client: sources.client,
      audio: sources.audio,
      clientId: sources.clientId,
      uiLocale: sources.uiLocale,
      ...(sources.profileId === undefined ? {} : { profileId: sources.profileId }),
    });
    const instance = sources.definition.createDevice(context);
    // The texts of the screen follow the language of the profile in force (C3-SET-010, L15-SET-014).
    language.follow(instance.status, sources.definition.setupProfiles);
    return instance;
  } catch (error: unknown) {
    // The device or its context could not be created: the warning goes to the injected logger (the
    // browser app discards it on purpose, TS-37) and the page shows an error instead of the device.
    sources.logger.warn("The device could not be started", {
      deviceId: sources.definition.manifest.id,
      reason: error instanceof Error ? error.name : "unknown",
    });
    return undefined;
  }
}

/** Props of {@link HostNotices}. */
interface HostNoticesProps {
  readonly client: SessionClient;
  readonly audio: AudioService;
  readonly logger: SessionLogger;
  readonly sound: SoundSwitch;
}

/**
 * The texts outside the device image, none of which takes a pointer event: the connection state, "Sound
 * off" while the sound is off and the audio unlock hint while it is wanted (DM-07).
 */
const HostNotices: Component<HostNoticesProps> = (props) => {
  const { t } = useTranslator();
  const connectionText = (): string | undefined => {
    const state = props.client.state();
    if (state === "reconnecting") {
      return t("common.deviceHost.connection.reconnecting");
    }
    return state === "closed" ? t("common.deviceHost.connection.closed") : undefined;
  };
  return (
    <>
      <Show when={connectionText()}>
        {(text) => (
          <p class={styles["connection"]} role="status">
            {text()}
          </p>
        )}
      </Show>
      <Show when={!props.sound.on()}>
        <p class={styles["silent"]} role="status">
          {t("common.deviceHost.soundOff")}
        </p>
      </Show>
      <Show when={props.sound.hintWanted()}>
        <AudioUnlockHint audio={props.audio} logger={props.logger} />
      </Show>
    </>
  );
};

/**
 * The device host: creates the device instance with its context,
 * shows its view inside the `FixedStage`, and disposes it when the page is
 * left. Outside the stage, it shows the connection state and, until audio is
 * unlocked, the sound hint. A device that publishes 12-lead records gets the shared records button
 * and 12-lead sheet in the host after the device stage, outside every stage (ADR 0026). The
 * menu button of the page follows them, also outside every stage and above them (DM-01, ADR 0031). A
 * device with a portrait stage gets a free bar of `PORTRAIT_MENU_BAR_PX` under it for that button (DM-23).
 */
export const DeviceHost: Component<DeviceHostProps> = (props) => {
  const translator = useTranslator();
  const { t, locale } = translator;
  // The device is created once; later changes of the props do not replace a running device.
  const instance = startDevice(untrack(() => ({ ...props, uiLocale: locale })));
  // The sound state starts from `?sound=off` once; the menu changes it later (DM-07).
  const sound = createSoundSwitch({
    audio: untrack(() => props.audio),
    logger: untrack(() => props.logger),
    initiallyOn: untrack(() => props.silent !== true),
  });
  onCleanup(() => {
    instance?.dispose();
  });

  return (
    <div class={styles["host"]}>
      <Show
        when={instance}
        fallback={
          <p class={styles["failure"]} role="alert">
            {t("common.deviceHost.error.startFailed")}
          </p>
        }
      >
        {(running) => (
          <>
            <FixedStage
              stage={props.definition.manifest.stage}
              {...(props.definition.manifest.portraitStage === undefined
                ? {}
                : {
                    portraitStage: props.definition.manifest.portraitStage,
                    portraitReserveBottom: PORTRAIT_MENU_BAR_PX,
                  })}
            >
              <Dynamic component={running().View} />
            </FixedStage>
            <InstanceTwelveLead instance={running()} manifest={props.definition.manifest} />
            <Show when={props.menu}>
              {(menu) => (
                <DeviceMenu
                  deviceName={titleText(translator, props.definition.manifest.titleKey)}
                  code={menu().code}
                  sound={sound}
                  onChangeDevice={menu().onChangeDevice}
                  onHome={menu().onHome}
                  onLeave={menu().onLeave}
                />
              )}
            </Show>
          </>
        )}
      </Show>
      <HostNotices client={props.client} audio={props.audio} logger={props.logger} sound={sound} />
    </div>
  );
};
