import { Show, createSignal, onCleanup, onMount } from "solid-js";

import type { Clock, TimerHandle } from "@openresus/kernel";

import { AlertCircleIcon, CloseIcon } from "./paper-icons.js";
import styles from "./Toast.module.css";

import type { Component } from "solid-js";

/**
 * What a toast says: `neutral` is a status (`role="status"`), `danger` an error that needs to be seen
 * (`role="alert"`, with an alert symbol so the tone is not colour alone, UI-32).
 */
export type ToastTone = "neutral" | "danger";

/** How long a toast stays when the owner does not say: 5 s. */
export const DEFAULT_TOAST_DURATION_MS = 5000;

/** Props of {@link Toast}. */
export interface ToastProps {
  /** The message. */
  readonly text: string;
  /** What the message is. */
  readonly tone: ToastTone;
  /** Accessible name of the 44 px × button. */
  readonly closeLabel: string;
  /** The clock the toast closes by. Without one the toast stays until it is closed with the ×. */
  readonly clock?: Clock | undefined;
  /** Milliseconds on the clock before it closes itself; the default is {@link DEFAULT_TOAST_DURATION_MS}. */
  readonly durationMs?: number | undefined;
  /** Called when the toast closes itself or the × is pressed. */
  readonly onClose: () => void;
}

/**
 * A box with a message and a 44 px × button (MX-05). It closes itself after `durationMs` measured on
 * the injected `Clock`, which a test moves by hand (TS-40); the timer is cleared when the toast
 * leaves. It is the box only: {@link ToastHost} places it.
 */
export const Toast: Component<ToastProps> = (props) => {
  let timer: TimerHandle | undefined;
  let timerClock: Clock | undefined;
  onMount(() => {
    timerClock = props.clock;
    const close = props.onClose;
    timer = timerClock?.setTimeout(close, props.durationMs ?? DEFAULT_TOAST_DURATION_MS);
  });
  onCleanup(() => {
    if (timer !== undefined) {
      timerClock?.clearTimeout(timer);
    }
  });
  return (
    <div
      class={styles["toast"]}
      data-tone={props.tone}
      role={props.tone === "danger" ? "alert" : "status"}
    >
      <Show when={props.tone === "danger"}>
        <AlertCircleIcon class={styles["symbol"]} />
      </Show>
      <span class={styles["text"]}>{props.text}</span>
      <button
        type="button"
        class={styles["close"]}
        aria-label={props.closeLabel}
        onClick={() => {
          props.onClose();
        }}
      >
        <CloseIcon size={18} />
      </button>
    </div>
  );
};

/** One message for the {@link ToastHost}: a newer `id` is a new toast. */
export interface ToastRequest {
  /** Identifies the message; a request with another `id` replaces the one that is shown. */
  readonly id: number;
  readonly text: string;
  readonly tone: ToastTone;
}

/** Props of {@link ToastHost}. */
export interface ToastHostProps {
  /** The message to show, or `undefined` for none. A new one replaces the shown one. */
  readonly toast: ToastRequest | undefined;
  /** The clock the toast closes by: the `clock` of the services. */
  readonly clock: Clock;
  /** Accessible name of the × button. */
  readonly closeLabel: string;
  /** Milliseconds before it closes itself; the default is {@link DEFAULT_TOAST_DURATION_MS}. */
  readonly durationMs?: number | undefined;
  /** Called with the `id` of a toast that closed, by the clock or by the ×. */
  readonly onClose?: (id: number) => void;
}

/**
 * Shows one toast at a time (MX-05): a newer request replaces the shown one and starts its
 * own five seconds; a closed one stays closed until another `id` arrives. It sits centred at the
 * bottom of its containing block, above the inset the screen gives with `--toast-inset` (the dock),
 * at most 36 rem wide, and does not catch the pointer outside the box.
 */
export const ToastHost: Component<ToastHostProps> = (props) => {
  const [closedId, setClosedId] = createSignal<number | undefined>(undefined);
  const shown = (): ToastRequest | undefined => {
    const request = props.toast;
    return request !== undefined && request.id !== closedId() ? request : undefined;
  };
  return (
    <Show when={shown()} keyed>
      {(request) => (
        <div class={styles["host"]}>
          <Toast
            text={request.text}
            tone={request.tone}
            closeLabel={props.closeLabel}
            clock={props.clock}
            durationMs={props.durationMs}
            onClose={() => {
              setClosedId(request.id);
              props.onClose?.(request.id);
            }}
          />
        </div>
      )}
    </Show>
  );
};
