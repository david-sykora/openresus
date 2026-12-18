import { Show, createSignal, onCleanup, onMount } from "solid-js";

import type { AudioService } from "@openresus/device-sdk";

import { useTranslator } from "../i18n/translator-context.js";
import styles from "./AudioUnlockHint.module.css";
import { unlockErrorCode } from "./unlock-error.js";

import type { SessionLogger } from "../session/session-logger.js";
import type { Component } from "solid-js";

/** Events that unlock audio: browsers accept a user gesture of one of these kinds. */
const UNLOCK_EVENTS = ["pointerdown", "pointerup", "keydown"] as const;

/** Props of {@link AudioUnlockHint}. */
export interface AudioUnlockHintProps {
  /** The audio service to unlock. */
  readonly audio: AudioService;
  /** Receives the entry for an unlock that failed. */
  readonly logger: SessionLogger;
}

/**
 * The hint that sound is off (L15-SND-005). It is a line of text outside
 * the device image. The first pointer or key event hides it and unlocks the
 * audio service; if the browser still refuses, the next event tries again.
 */
export const AudioUnlockHint: Component<AudioUnlockHintProps> = (props) => {
  const { t } = useTranslator();
  const [visible, setVisible] = createSignal(true);
  let unlocking = false;

  const removeListeners = (): void => {
    for (const name of UNLOCK_EVENTS) {
      document.removeEventListener(name, unlock, true);
    }
  };

  function unlock(): void {
    setVisible(false);
    if (unlocking) {
      return;
    }
    unlocking = true;
    props.audio
      .unlock()
      .then(() => {
        if (props.audio.isUnlocked) {
          removeListeners();
        }
      })
      .catch((error: unknown) => {
        // The browser refused to start audio; it is logged and the next gesture tries again.
        props.logger.warn("Audio could not be unlocked", { code: unlockErrorCode(error) });
      })
      .finally(() => {
        unlocking = false;
      });
  }

  onMount(() => {
    for (const name of UNLOCK_EVENTS) {
      document.addEventListener(name, unlock, true);
    }
  });
  onCleanup(removeListeners);

  return (
    <Show when={visible()}>
      <p class={styles["hint"]} role="status">
        {t("common.deviceHost.audioHint")}
      </p>
    </Show>
  );
};
