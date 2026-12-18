import { createSignal, untrack } from "solid-js";

import type { PresetSummary, RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { useServices } from "../../services/services-context.js";
import { LiveRegion } from "../../ui/LiveRegion.js";
import { useSessionNow } from "../shell/use-session-now.js";
import { readChangeTimeMs, writeChangeTimeMs } from "./change-time.js";
import { createEcgBusy } from "./ischemia/ecg-busy.js";
import { createPatientActions } from "./patient-actions.js";
import styles from "./patient.module.css";
import { PatientColumns } from "./PatientColumns.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { PatientCommandHandlers } from "./patient-commands.js";
import type { Component } from "solid-js";

/** Props of the content of the run screen. */
export interface PatientTabProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  readonly enabled: boolean;
}

function makeHandlers(
  t: ReturnType<typeof useTranslator>["t"],
  setBusy: (busy: boolean) => void,
  setRefusal: (text: string) => void,
): PatientCommandHandlers {
  return {
    setBusy,
    onRefusal: (): void => {
      setRefusal(t("controlPanel.shell.refusedCommand"));
    },
  };
}

/** The content of the run screen: the rhythm column and the mixing desk (MX-28, MX-92). */
export const PatientTab: Component<PatientTabProps> = (props) => {
  const { t } = useTranslator();
  const services = useServices();
  const clock = untrack(() => props.client.clock);
  const nowMs = useSessionNow(clock);
  const [busy, setBusy] = createSignal(false);
  const [shockBusy, setShockBusy] = createSignal(false);
  const ecg = createEcgBusy();
  const [refusal, setRefusal] = createSignal("");
  const [changeTime, setChangeTime] = createSignal(readChangeTimeMs(services.localStore));
  const handlers = (): PatientCommandHandlers => makeHandlers(t, setBusy, setRefusal);
  const actions = createPatientActions({
    client: () => props.client,
    idle: () => props.enabled && !busy(),
    changeTime,
    handlers,
    shockIdle: () => props.enabled && !shockBusy(),
    setShockBusy,
    setEcgBusy: ecg.setBusy,
    clearRefusal: () => {
      setRefusal("");
    },
  });
  return (
    <section class={styles["tab"]} aria-label={t("controlPanel.shell.patient")}>
      <LiveRegion message={refusal()} />
      <PatientColumns
        client={props.client}
        rhythms={props.rhythms}
        presets={props.presets}
        enabled={props.enabled}
        busy={busy()}
        shockBusy={shockBusy()}
        ecgBusy={ecg.busy()}
        changeTime={changeTime()}
        nowMs={nowMs()}
        clock={clock}
        onChangeTime={(value) => {
          setChangeTime(value);
          writeChangeTimeMs(services.localStore, value);
        }}
        onSetRhythm={actions.onSetRhythm}
        onApplyPreset={actions.onApplyPreset}
        onSetStability={actions.onSetStability}
        onForceMeasurable={actions.onForceMeasurable}
        onSetArtefact={actions.onSetArtefact}
        onSendVitals={actions.onSendVitals}
        onSetNextShock={actions.onSetNextShock}
        onSetEcgPathology={actions.onSetEcgPathology}
        onVitalRefusal={() => {
          setRefusal(t("controlPanel.shell.refusedCommand"));
        }}
      />
    </section>
  );
};
