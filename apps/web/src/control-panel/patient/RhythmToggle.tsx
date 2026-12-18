import { useTranslator } from "../../i18n/translator-context.js";
import { classNames } from "../../ui/class-names.js";
import { DisclosureToggle } from "../../ui/Disclosure.js";
import styles from "./rhythm-toggle.module.css";

import type { Component } from "solid-js";

/** Props of {@link RhythmToggle} (MX-30). */
export interface RhythmToggleProps {
  /** Below 700 px: the button "Change" in the rhythm card instead of the bar "Change rhythm". */
  readonly compact: boolean;
  /** How many quick rhythms the bar announces while it is collapsed. */
  readonly quickCount: number;
  readonly open: boolean;
  /** Id of the region of the quick rhythms, for `aria-controls`. */
  readonly regionId: string;
  readonly onToggle: (open: boolean) => void;
}

/**
 * The toggle of "Change rhythm": a bar with the title and "<n> quick" that turns to "hide" while it
 * is open, and below 700 px the button "Change" (MX-30). The chevron turns with the state.
 */
export const RhythmToggle: Component<RhythmToggleProps> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={classNames([styles["box"], props.compact ? styles["compact"] : undefined])}>
      <DisclosureToggle
        variant="card"
        label={
          props.compact
            ? t("controlPanel.patient.changeShort")
            : t("controlPanel.patient.changeRhythm")
        }
        meta={
          props.compact
            ? undefined
            : props.open
              ? t("controlPanel.patient.hideRhythms")
              : t("controlPanel.patient.quickCount", { count: props.quickCount })
        }
        open={props.open}
        regionId={props.regionId}
        onToggle={props.onToggle}
      />
    </div>
  );
};
