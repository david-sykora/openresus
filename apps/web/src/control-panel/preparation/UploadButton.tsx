import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { useLinkReason } from "./link-reason.js";
import { SpinnerArcIcon, UploadIcon } from "./setup-icons.js";
import spinner from "./setup-spinner.module.css";

import type { ScenarioSectionContext } from "./scenario-context.js";
import type { Component } from "solid-js";

/** Props of {@link UploadButton}. */
export interface UploadButtonProps {
  readonly ctx: ScenarioSectionContext;
  /** What the button says while nothing is uploading. */
  readonly label: string;
  /** Opens the file dialog. */
  readonly onPick: () => void;
  /** The outline button of the phone block: 48 px high and as wide as its column (SI-60). */
  readonly block?: boolean;
  /** An upload icon before the label. */
  readonly icon?: boolean;
}

/**
 * The outline button that opens the file dialog (SI-60, SI-61, SI-65). While the request is in
 * flight it shows the spinner and "Uploading…" and exposes `aria-busy` (SI-62); it is greyed while
 * another command is in flight, while the panel is reconnecting and after the run started.
 */
export const UploadButton: Component<UploadButtonProps> = (props) => {
  const { t } = useTranslator();
  const linkReason = useLinkReason();
  const busy = (): boolean => props.ctx.importer.busy();
  return (
    <Button
      variant="outline"
      tall
      block={props.block === true}
      busy={busy()}
      disabled={props.ctx.busy() || props.ctx.offline() || props.ctx.readOnly()}
      describedBy={props.ctx.offline() ? linkReason() : undefined}
      label={busy() ? t("controlPanel.preparation.scenario.import.uploading") : props.label}
      leadingIcon={
        busy() ? (
          <SpinnerArcIcon class={spinner["turn"]} size={20} />
        ) : props.icon === true ? (
          <UploadIcon size={20} />
        ) : undefined
      }
      onClick={props.onPick}
    />
  );
};
