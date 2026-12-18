import { Show, createMemo, createUniqueId, untrack } from "solid-js";

import type { Clock } from "@openresus/kernel";
import type {
  EcgPathologyValue,
  PresetSummary,
  RhythmSummary,
  ShockOutcome,
} from "@openresus/protocol";

import { usePacingDialogState } from "../shell/pacing-dialog-state.js";
import { PANEL_WIDTHS_PX } from "../shell/panel-widths.js";
import { createRhythmColumnState, useRhythmColumnState } from "../shell/rhythm-column-state.js";
import { useMinWidth } from "../shell/use-min-width.js";
import { AdvancedDisclosure, AdvancedToggle } from "./AdvancedContent.js";
import { QuickRegion } from "./QuickRhythms.js";
import styles from "./rhythm-column.module.css";
import { quickRhythmsOf } from "./rhythm-groups.js";
import { RhythmCard } from "./RhythmCard.js";
import { RhythmToggle } from "./RhythmToggle.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RhythmColumnState } from "../shell/rhythm-column-state.js";
import type { StabilityKind } from "./patient-commands.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link RhythmColumn} (MX-28..MX-32). */
export interface RhythmColumnProps {
  readonly client: InstructorSessionClient;
  readonly rhythms: readonly RhythmSummary[];
  readonly presets: readonly PresetSummary[];
  /** The panel is joined. */
  readonly enabled: boolean;
  /** A patient command is in flight. */
  readonly busy: boolean;
  /** A `setNextShockOutcome` is in flight. */
  readonly shockBusy: boolean;
  /** A `setEcgPathology` is in flight. */
  readonly ecgBusy: boolean;
  readonly clock: Clock;
  readonly onSetRhythm: (rhythm: RhythmSummary, rateBpm: number | undefined) => void;
  readonly onSetStability: (kind: StabilityKind) => void;
  readonly onSetNextShock: (outcome: ShockOutcome | null) => void;
  /** Sends `setEcgPathology`; resolves to whether the session accepted it. */
  readonly onSetEcgPathology: (value: EcgPathologyValue) => Promise<boolean>;
}

/** The state of the run screen, or a state of the column's own when it is shown outside one. */
function stateOf(): RhythmColumnState {
  return useRhythmColumnState() ?? createRhythmColumnState();
}

/** Props of {@link AdvancedPart}. */
interface AdvancedPartProps extends RhythmColumnProps {
  readonly state: RhythmColumnState;
  readonly regionId: string;
  readonly toggleElsewhere: boolean;
}

/** The disclosure "Advanced" of the column with its state in the run screen (MX-32). */
const AdvancedPart: Component<AdvancedPartProps> = (props) => {
  const pacingDialog = usePacingDialogState();
  return (
    <AdvancedDisclosure
      client={props.client}
      rhythms={props.rhythms}
      presets={props.presets}
      enabled={props.enabled}
      shockBusy={props.shockBusy}
      ecgBusy={props.ecgBusy}
      clock={props.clock}
      onSetNextShock={props.onSetNextShock}
      onSetEcgPathology={props.onSetEcgPathology}
      onOpenPacing={() => {
        pacingDialog?.setOpen(true);
      }}
      open={props.state.advancedOpen()}
      regionId={props.regionId}
      toggleElsewhere={props.toggleElsewhere}
      onToggle={props.state.setAdvancedOpen}
    />
  );
};

/**
 * The rhythm column of the run screen (MX-28): the rhythm card, the disclosure "Change rhythm"
 * with the quick rhythms and the disclosure "Advanced" with "After the next shock", "Myocardial
 * ischemia" and the row "Pacing". The two disclosures start collapsed and keep their state in the
 * run screen. From 700 px the toggles stand in one row beside the card; below it "Change" and
 * "Advanced" are in the card (the opened content stays under the card). Not joined: the controls
 * inside are disabled and the disclosures still open and close (MX-36).
 */
export const RhythmColumn: Component<RhythmColumnProps> = (props) => {
  const state = untrack(stateOf);
  const tablet = useMinWidth(PANEL_WIDTHS_PX.tablet);
  const quickId = createUniqueId();
  const advancedId = createUniqueId();
  const snapshot = (): ReturnType<InstructorSessionClient["snapshot"]> => props.client.snapshot();
  const current = createMemo(() => props.rhythms.find((item) => item.id === snapshot()?.rhythm.id));
  const changeToggle = (): JSX.Element => (
    <RhythmToggle
      compact={!tablet()}
      quickCount={quickRhythmsOf(props.rhythms).length}
      open={state.rhythmsOpen()}
      regionId={quickId}
      onToggle={state.setRhythmsOpen}
    />
  );
  const advancedToggle = (): JSX.Element => (
    <AdvancedToggle
      open={state.advancedOpen()}
      regionId={advancedId}
      onToggle={state.setAdvancedOpen}
    />
  );
  return (
    <div class={styles["column"]}>
      <div class={styles["card"]}>
        <RhythmCard
          rhythm={current()}
          hemodynamics={snapshot()?.hemodynamics ?? null}
          disabled={!props.enabled}
          busy={props.busy}
          onSetStability={props.onSetStability}
          action={tablet() ? undefined : changeToggle()}
          footer={tablet() ? undefined : advancedToggle()}
        />
      </div>
      <Show when={tablet()}>
        <div class={styles["changeToggle"]}>{changeToggle()}</div>
      </Show>
      <QuickRegion
        regionId={quickId}
        open={state.rhythmsOpen()}
        rhythms={props.rhythms}
        currentId={snapshot()?.rhythm.id}
        disabled={!props.enabled}
        busy={props.busy}
        onSetRhythm={props.onSetRhythm}
      />
      <AdvancedPart {...props} state={state} regionId={advancedId} toggleElsewhere={!tablet()} />
    </div>
  );
};
