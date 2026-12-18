import { createSignal, onCleanup } from "solid-js";

import type { TimerHandle } from "@openresus/kernel";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";

import type { Accessor } from "solid-js";

/** How long "Copied" replaces the label of the copy button (SX-06). */
export const COPIED_LABEL_MS = 2000;

/** What a copy button shows and does (SX-06). */
export interface CopyFeedback {
  /** The label is "Copied" for {@link COPIED_LABEL_MS}. */
  readonly copied: Accessor<boolean>;
  /** The words of a failed copy for a live region; empty while there is none. */
  readonly failure: Accessor<string>;
  /** Writes the text to the clipboard. */
  readonly copy: () => void;
}

/**
 * The state of a copy button: a copy that worked turns the label into "Copied" for two seconds on
 * the injected clock (a second copy starts the two seconds again), and one that the browser refused
 * keeps the label and gives the existing failure text for a live region (SX-06).
 *
 * @param text - What is copied, read when the button is pressed.
 */
export function createCopyFeedback(text: Accessor<string>): CopyFeedback {
  const { t } = useTranslator();
  const services = useServices();
  const [copied, setCopied] = createSignal(false);
  const [failure, setFailure] = createSignal("");
  let timer: TimerHandle | undefined;
  const stopTimer = (): void => {
    if (timer !== undefined) {
      services.clock.clearTimeout(timer);
      timer = undefined;
    }
  };
  onCleanup(stopTimer);
  const showCopied = (): void => {
    stopTimer();
    setCopied(true);
    timer = services.clock.setTimeout(() => {
      timer = undefined;
      setCopied(false);
    }, COPIED_LABEL_MS);
  };
  const copy = (): void => {
    stopTimer();
    setCopied(false);
    setFailure("");
    void services.writeClipboard(text()).then(showCopied, (reason: unknown) => {
      // The clipboard rejects when the browser does not let the page write it: the label stays and
      // the live region says so.
      services.logger.warn("The clipboard write failed", {
        reason: reason instanceof Error ? reason.name : "unknown",
      });
      setFailure(t("controlPanel.ui.copy.failed"));
    });
  };
  return { copied, failure, copy };
}
