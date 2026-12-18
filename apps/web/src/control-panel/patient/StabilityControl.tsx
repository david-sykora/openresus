import { useTranslator } from "../../i18n/translator-context.js";
import { SegmentedControl } from "../../ui/SegmentedControl.js";

import type { StabilityKind } from "./patient-commands.js";
import type { Component } from "solid-js";

/** Props of {@link StabilityControl}. */
export interface StabilityControlProps {
  /** The hemodynamic state of the patient; `null` until it is set: then nothing is selected (RP-05). */
  readonly value: StabilityKind | null;
  readonly disabled: boolean;
  /** A command is in flight: the control is disabled. */
  readonly busy: boolean;
  readonly onSet: (kind: StabilityKind) => void;
}

function kindOf(value: string): StabilityKind | undefined {
  if (value === "stable" || value === "unstable") {
    return value;
  }
  return undefined;
}

/**
 * "Stable | Unstable": a segmented control in selection mode, bound to the hemodynamic state of the
 * snapshot, so every panel shows the same state (RP-05).
 */
export const StabilityControl: Component<StabilityControlProps> = (props) => {
  const { t } = useTranslator();
  return (
    <SegmentedControl
      label={t("controlPanel.patient.stateLabel")}
      labelHidden
      value={props.value ?? ""}
      options={[
        { value: "stable", label: t("controlPanel.patient.stable") },
        { value: "unstable", label: t("controlPanel.patient.unstable") },
      ]}
      disabled={props.disabled || props.busy}
      onChange={(value) => {
        const kind = kindOf(value);
        if (kind !== undefined) {
          props.onSet(kind);
        }
      }}
    />
  );
};
