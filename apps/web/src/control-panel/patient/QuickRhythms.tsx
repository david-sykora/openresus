import { For, Show, createSignal } from "solid-js";

import type { RhythmSummary } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { AllRhythmsDialog } from "./AllRhythmsDialog.js";
import styles from "./quick-rhythms.module.css";
import { quickRhythmsOf } from "./rhythm-groups.js";
import { RhythmTile } from "./RhythmTile.js";

import type { Component } from "solid-js";

/** Props of {@link QuickRhythms} (MX-30, MX-31). */
export interface QuickRhythmsProps {
  readonly rhythms: readonly RhythmSummary[];
  readonly currentId: string | undefined;
  readonly disabled: boolean;
  readonly busy: boolean;
  readonly onSetRhythm: (rhythm: RhythmSummary, rateBpm: number | undefined) => void;
}

/**
 * The content of the open "Change rhythm": the quick rhythms as tiles in two columns and the quiet
 * "All rhythms…", which opens the dialog of the whole catalogue (MX-30, MX-31). A tap sends
 * `setRhythm` without `keepVitals`, so the default vitals of the rhythm apply at once (PC-06), and
 * the disclosure stays open.
 */
export const QuickRhythms: Component<QuickRhythmsProps> = (props) => {
  const { t } = useTranslator();
  const [open, setOpen] = createSignal(false);
  return (
    <div class={styles["quick"]} role="group" aria-label={t("controlPanel.patient.changeRhythm")}>
      <div class={styles["tiles"]}>
        <For each={quickRhythmsOf(props.rhythms)}>
          {(rhythm) => (
            <RhythmTile
              rhythm={rhythm}
              current={rhythm.id === props.currentId}
              disabled={props.disabled}
              busy={props.busy}
              onSelect={(chosen) => {
                props.onSetRhythm(chosen, undefined);
              }}
            />
          )}
        </For>
      </div>
      <div class={styles["all"]}>
        <Button
          label={t("controlPanel.patient.allRhythms")}
          variant="quiet"
          disabled={props.disabled || props.busy}
          onClick={() => {
            setOpen(true);
          }}
        />
      </div>
      <AllRhythmsDialog
        open={open()}
        rhythms={props.rhythms}
        currentId={props.currentId}
        disabled={props.disabled}
        busy={props.busy}
        onClose={() => {
          setOpen(false);
        }}
        onApply={props.onSetRhythm}
      />
    </div>
  );
};

/** Props of {@link QuickRegion}. */
export interface QuickRegionProps extends QuickRhythmsProps {
  readonly open: boolean;
  /** Id of the region, the one the toggle names in `aria-controls`. */
  readonly regionId: string;
}

/** The region the toggle "Change rhythm" opens; the quick rhythms are built only while it is open. */
export const QuickRegion: Component<QuickRegionProps> = (props) => (
  <div id={props.regionId} class={styles["region"]} hidden={!props.open}>
    <Show when={props.open}>
      <QuickRhythms
        rhythms={props.rhythms}
        currentId={props.currentId}
        disabled={props.disabled}
        busy={props.busy}
        onSetRhythm={props.onSetRhythm}
      />
    </Show>
  </div>
);
