import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./import-card.module.css";
import { ImportProblemView } from "./ImportProblemView.js";
import { useLinkReason } from "./link-reason.js";
import { FileIcon } from "./setup-icons.js";
import { UploadButton } from "./UploadButton.js";
import { createFilePicker } from "./use-file-picker.js";

import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component } from "solid-js";

/** Props of {@link ImportFileRow}. */
export interface ImportFileRowProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
  /** The file name as the server stored it. */
  readonly fileName: string;
}

/**
 * The 44 px row of the card of an imported scenario (SI-63): a file icon, the file name in
 * monospace cut with an ellipsis (the whole name is its title) and the text button "Upload again",
 * which opens the file input and uploads again like the block did. The button is gone once the run
 * has started. A file that "Upload again" sent and that cannot be used is answered under the row
 * like in the block (SI-65, SI-66): the list with its block is not on the page then, and the chosen
 * scenario stays.
 */
export const ImportFileRow: Component<ImportFileRowProps> = (props) => {
  const { t } = useTranslator();
  const linkReason = useLinkReason();
  const picker = createFilePicker((file) => {
    props.section.upload(file);
  });
  return (
    <>
      <div class={styles["file"]}>
        <FileIcon class={styles["icon"]} size={20} />
        <span class={styles["name"]} title={props.fileName} data-analytics-mask="">
          {props.fileName}
        </span>
        <Show when={!props.ctx.readOnly()}>
          <div class={styles["again"]}>
            <Button
              variant="quiet"
              busy={props.ctx.importer.busy()}
              disabled={props.ctx.busy() || props.ctx.offline()}
              describedBy={props.ctx.offline() ? linkReason() : undefined}
              label={
                props.ctx.importer.busy()
                  ? t("controlPanel.preparation.scenario.import.uploading")
                  : t("controlPanel.preparation.scenario.import.reupload")
              }
              onClick={picker.open}
            />
          </div>
        </Show>
        {picker.input}
      </div>
      <Show when={props.ctx.importer.problem()}>
        {(problem) => (
          <ImportProblemView
            problem={problem()}
            action={
              <UploadButton
                ctx={props.ctx}
                label={t("controlPanel.preparation.scenario.import.pickOther")}
                onPick={picker.open}
              />
            }
          />
        )}
      </Show>
    </>
  );
};
