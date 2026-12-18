import { Show, createEffect, createSignal, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import { createPendingToggle } from "../pending-toggle.js";
import { formatRunTime } from "../shell/format-run-time.js";
import styles from "./dock.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { PendingToggle } from "../pending-toggle.js";
import type { Accessor, Component } from "solid-js";

/** Translates one key. */
type Translate = ReturnType<typeof useTranslator>["t"];

/** The four looks of the CPR slot. */
export type CprState = "off" | "need" | "on" | "pending";

/** Props of {@link CprSlot}. */
export interface CprSlotProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  /** How long CPR has gone without paused time, in milliseconds; `undefined` when unknown. */
  readonly durationMs: number | undefined;
}

function bindCprToggle(client: InstructorSessionClient, onRefusal: () => void): PendingToggle {
  return createPendingToggle({
    clock: client.clock,
    snapshotSeq: () => client.snapshot()?.seq ?? 0,
    send: (wanted) =>
      client.send({ type: "setFlags", flags: { cprInProgress: wanted } }).then((result) => {
        return result.ok;
      }),
    onRefusal,
  });
}

/**
 * The state of the slot: pending while a send is outstanding, on while CPR runs, need when the
 * rhythm has no pulse and CPR is off, off otherwise.
 */
export function cprStateOf(pending: boolean, on: boolean, noPulse: boolean): CprState {
  if (pending) {
    return "pending";
  }
  if (on) {
    return "on";
  }
  return noPulse ? "need" : "off";
}

/** The state and the actions behind the CPR slot. */
interface CprControl {
  readonly state: Accessor<CprState>;
  readonly shown: Accessor<boolean>;
  readonly pending: Accessor<boolean>;
  readonly refusal: Accessor<string>;
  readonly press: () => void;
}

/** Makes the optimistic CPR toggle of a client. */
function createCprControl(client: InstructorSessionClient, enabled: Accessor<boolean>): CprControl {
  const { t } = useTranslator();
  const [refusal, setRefusal] = createSignal("");
  const confirmed = (): boolean => client.snapshot()?.flags.cprInProgress === true;
  const toggle = bindCprToggle(client, () => {
    setRefusal(t("controlPanel.shell.refusedCommand"));
  });
  createEffect(() => {
    toggle.onSnapshotSeq(client.snapshot()?.seq ?? 0);
  });
  const shown = (): boolean => toggle.wanted() ?? confirmed();
  const pending = (): boolean => toggle.wanted() !== undefined;
  const noPulse = (): boolean => client.snapshot()?.rhythm.category === "nonPerfusing";
  return {
    state: () => cprStateOf(pending(), shown(), noPulse()),
    shown,
    pending,
    refusal,
    press: (): void => {
      if (enabled()) {
        setRefusal("");
        toggle.press(confirmed());
      }
    },
  };
}

/** The hint under the title of each state. */
function hintOf(t: Translate, state: CprState): string {
  switch (state) {
    case "pending":
      return t("controlPanel.run.dock.cpr.pending");
    case "on":
      return t("controlPanel.run.dock.cpr.on");
    case "need":
      return t("controlPanel.run.dock.cpr.need");
    case "off":
      return t("controlPanel.run.dock.cpr.off");
    default: {
      const unexpected: never = state;
      return unexpected;
    }
  }
}

/**
 * The CPR slot of the dock: a toggle with an optimistic state. Off, need (no pulse and CPR
 * off), on (a pulsing dot and the CPR duration) and pending.
 */
export const CprSlot: Component<CprSlotProps> = (props) => {
  const { t } = useTranslator();
  const control = untrack(() => createCprControl(props.client, () => props.enabled));
  return (
    <div class={styles["cell"]}>
      <button
        type="button"
        class={classNames([styles["slot"], styles["cpr"]])}
        data-state={control.state()}
        aria-pressed={control.shown()}
        aria-busy={control.pending()}
        disabled={!props.enabled}
        onClick={control.press}
      >
        <span class={styles["cprTop"]}>
          <Show when={control.state() === "on"}>
            <span class={styles["pulse"]} data-testid="cpr-pulse" aria-hidden="true" />
          </Show>
          <span class={styles["slotTitle"]}>{t("controlPanel.run.dock.cpr.title")}</span>
          <Show when={control.state() === "on" && props.durationMs !== undefined}>
            <span class={styles["cprTime"]} data-testid="cpr-duration">
              {formatRunTime(props.durationMs ?? 0)}
            </span>
          </Show>
        </span>
        <span class={styles["slotHint"]}>{hintOf(t, control.state())}</span>
      </button>
      <div class={styles["srOnly"]}>
        <LiveRegion message={control.refusal()} />
      </div>
    </div>
  );
};
