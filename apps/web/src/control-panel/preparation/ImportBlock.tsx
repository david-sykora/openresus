import { Show, createSignal, createUniqueId } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { BREAKPOINTS_PX } from "../../ui/breakpoints.js";
import { InlineAlert } from "../../ui/InlineAlert.js";
import { SOCIAL_LINKS, scenarioGuideLinks } from "../../ui/repository-link.js";
import { useMinWidth } from "../shell/use-min-width.js";
import styles from "./import-block.module.css";
import { ImportErrors } from "./ImportErrors.js";
import { ScenarioGuideLinks } from "./ScenarioGuideLinks.js";
import { UploadIcon } from "./setup-icons.js";
import { UploadButton } from "./UploadButton.js";
import { createFilePicker } from "./use-file-picker.js";

import type { InvalidFileProblem } from "./import-problem.js";
import type { ScenarioSectionContext } from "./scenario-context.js";
import type { ScenarioSectionState } from "./use-scenario-section.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link ImportBlock}. */
export interface ImportBlockProps {
  readonly ctx: ScenarioSectionContext;
  readonly section: ScenarioSectionState;
}

/** Props of the two layouts of the block. */
interface LayoutProps extends ImportBlockProps {
  /** Opens the file dialog of the block. */
  readonly onPick: () => void;
  /** The problems of the last upload, `undefined` when it had none or its problem is one line. */
  readonly invalid: InvalidFileProblem | undefined;
  /** The one-line problem of the last upload (SI-66). */
  readonly refused: string | undefined;
}

/** The first file of a drop; `undefined` when the drop carries none (SI-61). */
function droppedFile(event: DragEvent): File | undefined {
  return event.dataTransfer?.files.item(0) ?? undefined;
}

/** The phone layout (SI-60): the hint or the error block, the one-line refusal and the full-width button. */
const PhoneLayout: Component<LayoutProps> = (props) => {
  const { t } = useTranslator();
  const button = (): JSX.Element => (
    <UploadButton
      ctx={props.ctx}
      label={
        props.invalid === undefined
          ? t("controlPanel.preparation.scenario.import.upload")
          : t("controlPanel.preparation.scenario.import.pickOther")
      }
      onPick={props.onPick}
      block
      icon
    />
  );
  return (
    <>
      <Show
        when={props.invalid}
        fallback={
          <p class={styles["hint"]}>{t("controlPanel.preparation.scenario.import.hint")}</p>
        }
      >
        {(problem) => <ImportErrors problem={problem()} action={button()} />}
      </Show>
      <Show when={props.refused}>{(text) => <InlineAlert tone="error" text={text()} />}</Show>
      <Show when={props.invalid === undefined}>{button()}</Show>
    </>
  );
};

/**
 * The drop area from `--split` (SI-61): a 2 px dashed border (solid ink while a file is dragged
 * over it), the 28 px icon, "Drop a .yaml file here", "or", the button "Choose a file" and the hint
 * (or the error block). A drop takes the first file; a drop with no file does nothing.
 */
const DropArea: Component<LayoutProps> = (props) => {
  const { t } = useTranslator();
  const [over, setOver] = createSignal(false);
  return (
    <div
      class={styles["dropArea"]}
      data-over={over() ? "" : undefined}
      data-testid="scenario-import-drop"
      onDragEnter={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node && event.currentTarget.contains(next))) {
          setOver(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const file = droppedFile(event);
        if (file !== undefined && !props.ctx.busy()) {
          props.section.upload(file);
        }
      }}
    >
      <UploadIcon class={styles["dropIcon"]} size={28} />
      <p class={styles["dropTitle"]}>{t("controlPanel.preparation.scenario.import.dropTitle")}</p>
      <p class={styles["dropOr"]}>{t("controlPanel.preparation.scenario.import.dropOr")}</p>
      <UploadButton
        ctx={props.ctx}
        label={
          props.invalid === undefined
            ? t("controlPanel.preparation.scenario.import.pickFile")
            : t("controlPanel.preparation.scenario.import.pickOther")
        }
        onPick={props.onPick}
      />
      <Show
        when={props.invalid}
        fallback={
          <p class={styles["hint"]}>{t("controlPanel.preparation.scenario.import.hint")}</p>
        }
      >
        {(problem) => <ImportErrors problem={problem()} />}
      </Show>
      <Show when={props.refused}>{(text) => <InlineAlert tone="error" text={text()} />}</Show>
    </div>
  );
};

/**
 * The block "Custom scenario" at the end of the list (SI-60, SI-61, SI-65, SI-66): a hairline, the
 * `h3`, the hint (or, after a file with problems, the alert block with "Choose another file") and
 * the full-width outline button "Upload a .yaml file" that opens a hidden file input. From
 * `--split` the button stands in a drop area. A refused or unreadable file is one alert line and
 * the normal button stays. Under the button (on a phone) or under the drop area (from `--split`)
 * stands the row of three text links to the format page, the built-in scenarios and the prompt
 * (SI-71); it is part of every state of the block and absent when the repository address is empty.
 */
export const ImportBlock: Component<ImportBlockProps> = (props) => {
  const { t } = useTranslator();
  const headingId = createUniqueId();
  const desktop = useMinWidth(BREAKPOINTS_PX.split);
  const picker = createFilePicker((file) => {
    props.section.upload(file);
  });
  const invalid = (): InvalidFileProblem | undefined => {
    const problem = props.ctx.importer.problem();
    return problem?.kind === "invalid" ? problem : undefined;
  };
  const refused = (): string | undefined => {
    const problem = props.ctx.importer.problem();
    return problem?.kind === "refused" ? problem.text : undefined;
  };
  return (
    <section class={styles["block"]} aria-labelledby={headingId}>
      <h3 id={headingId} class={styles["title"]}>
        {t("controlPanel.preparation.scenario.import.title")}
      </h3>
      <Show
        when={desktop()}
        fallback={
          <PhoneLayout {...props} onPick={picker.open} invalid={invalid()} refused={refused()} />
        }
      >
        <DropArea {...props} onPick={picker.open} invalid={invalid()} refused={refused()} />
      </Show>
      <Show when={scenarioGuideLinks(SOCIAL_LINKS)}>
        {(links) => <ScenarioGuideLinks links={links()} />}
      </Show>
      {picker.input}
    </section>
  );
};
