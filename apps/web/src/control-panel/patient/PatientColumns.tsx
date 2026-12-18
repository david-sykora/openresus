import type { Clock } from "@openresus/kernel";
import type {
  EcgPathologyValue,
  PartialNumericVitals,
  PresetSummary,
  RhythmSummary,
  ShockOutcome,
} from "@openresus/protocol";

import styles from "./patient.module.css";
import { RhythmColumn } from "./RhythmColumn.js";
import { VitalsDesk } from "./VitalsDesk.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { ChangeTimeMs } from "./change-time.js";
import type { ArtefactFlag, StabilityKind } from "./patient-commands.js";
import type { Component } from "solid-js";

/** Props of the two columns of the run screen. */
export interface PatientColumnsProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  readonly enabled: boolean;
  readonly busy: boolean;
  /** A `setNextShockOutcome` is in flight. */
  readonly shockBusy: boolean;
  /** A `setEcgPathology` is in flight. */
  readonly ecgBusy: boolean;
  readonly changeTime: ChangeTimeMs;
  readonly nowMs: number;
  readonly clock: Clock;
  readonly onChangeTime: (value: ChangeTimeMs) => void;
  readonly onSetRhythm: (rhythm: RhythmSummary, rateBpm: number | undefined) => void;
  readonly onApplyPreset: (presetId: string, transitionMs: ChangeTimeMs) => void;
  readonly onSetStability: (kind: StabilityKind) => void;
  readonly onForceMeasurable: (forced: boolean) => void;
  /** Sends `setFlags` for an artefact of the patient; resolves to whether the session accepted it. */
  readonly onSetArtefact: (flag: ArtefactFlag, value: boolean) => Promise<boolean>;
  readonly onSendVitals: (vitals: PartialNumericVitals) => Promise<boolean>;
  readonly onSetNextShock: (outcome: ShockOutcome | null) => void;
  /** Sends `setEcgPathology`; resolves to whether the session accepted it. */
  readonly onSetEcgPathology: (value: EcgPathologyValue) => Promise<boolean>;
  readonly onVitalRefusal: () => void;
}

/**
 * The columns of the run screen (MX-28): the rhythm column on the left (300 px, 360 px from `--wide`) with the
 * mixing desk "Vital signs" (MX-38) to its right, from `--split`; each column scrolls by itself
 * when it is taller than the content. Below `--split` the column stands above the vitals.
 */
export const PatientColumns: Component<PatientColumnsProps> = (props) => (
  <div class={styles["columns"]}>
    <div class={styles["column"]}>
      <RhythmColumn
        client={props.client}
        rhythms={props.rhythms}
        presets={props.presets}
        enabled={props.enabled}
        busy={props.busy}
        shockBusy={props.shockBusy}
        ecgBusy={props.ecgBusy}
        clock={props.clock}
        onSetRhythm={props.onSetRhythm}
        onSetStability={props.onSetStability}
        onSetNextShock={props.onSetNextShock}
        onSetEcgPathology={props.onSetEcgPathology}
      />
    </div>
    <div class={styles["column"]}>
      <VitalsDesk
        client={props.client}
        rhythms={props.rhythms}
        presets={props.presets}
        enabled={props.enabled}
        busy={props.busy}
        changeTime={props.changeTime}
        nowMs={props.nowMs}
        clock={props.clock}
        onChangeTime={props.onChangeTime}
        onApplyPreset={props.onApplyPreset}
        onSendVitals={props.onSendVitals}
        onSetArtefact={props.onSetArtefact}
        onForceMeasurable={props.onForceMeasurable}
        onVitalRefusal={props.onVitalRefusal}
      />
    </div>
  </div>
);
