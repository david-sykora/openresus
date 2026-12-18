import { createMemo, untrack } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { createRunClock } from "../shell/run-clock.js";
import { useSessionNow } from "../shell/use-session-now.js";
import { analysisView } from "./analysis-model.js";
import { cprDurationMs } from "./cpr-duration.js";
import { CprSlot } from "./CprSlot.js";
import styles from "./dock.module.css";
import { EventSlot } from "./EventSlot.js";
import { TimeCard } from "./TimeCard.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { AnalysisView } from "./analysis-model.js";
import type { Component } from "solid-js";

/** Props of {@link Dock}. */
export interface DockProps {
  readonly client: InstructorSessionClient;
  /** The panel is joined; otherwise every slot is disabled and dimmed. */
  readonly enabled: boolean;
}

/**
 * The dock of the run screen (MX-80): three places that never move, CPR, the time card (the
 * analysis tile and the run time with its button) and "+ Record an event". Only the state of a
 * place changes. Not joined, every control is disabled and the dock is dimmed.
 */
export const Dock: Component<DockProps> = (props) => {
  const { t } = useTranslator();
  const client = untrack(() => props.client);
  const nowMs = useSessionNow(client.clock);
  const clock = createRunClock(client);
  const cprOn = (): boolean => client.snapshot()?.flags.cprInProgress === true;
  const instant = (): number => {
    const run = client.sessionState()?.run;
    return run?.endedAtMs ?? nowMs();
  };
  const analysis = createMemo((): AnalysisView =>
    analysisView({
      cprOn: cprOn(),
      entries: client.events(),
      pauses: clock().pauses,
      nowMs: instant(),
    }),
  );
  const duration = (): number | undefined =>
    cprDurationMs(client.events(), clock().pauses, instant());
  return (
    <div
      class={styles["dock"]}
      role="group"
      aria-label={t("controlPanel.run.dock.label")}
      data-enabled={props.enabled}
      data-modal-inert=""
      data-region="dock"
    >
      <CprSlot client={props.client} enabled={props.enabled} durationMs={duration()} />
      <TimeCard
        client={props.client}
        enabled={props.enabled}
        nowMs={nowMs()}
        analysis={analysis()}
      />
      <EventSlot client={props.client} enabled={props.enabled} />
    </div>
  );
};
