import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { ChoiceGroup } from "../ChoiceGroup.js";
import { classNames } from "../class-names.js";
import { splitLabelNote } from "../label-note.js";
import styles from "./Gallery.module.css";

import type { ChoiceOption } from "../ChoiceGroup.js";
import type { LabelWithNote } from "../label-note.js";
import type { Component } from "solid-js";

/** The row choice has one option that is always chosen: a change has nothing to do. */
function noChange(): void {
  // The sample is a picture of the chosen row; there is no other value to take.
}

/** The one-row choice with a muted line, chosen (SX-34). */
const RowChoiceSample: Component = () => {
  const { t } = useTranslator();
  return (
    <ChoiceGroup
      label={t("controlPanel.ui.gallery.paperChoiceRowGroup")}
      options={[
        {
          value: "manual",
          label: t("controlPanel.ui.gallery.paperChoiceRowLabel"),
          description: t("controlPanel.ui.gallery.paperChoiceRowLine"),
        },
      ]}
      value="manual"
      columns={1}
      columnsSplit={1}
      rows
      selectedText={t("controlPanel.ui.gallery.paperChoiceRowSelected")}
      onChange={noChange}
    />
  );
};

/** The choice group with fixed option heights, 52 px and 48 px at every width (SX-61, SX-65). */
const HeightChoiceSamples: Component = () => {
  const { t } = useTranslator();
  const [tall, setTall] = createSignal("preview");
  const [comfortable, setComfortable] = createSignal("preview");
  const options = (): readonly ChoiceOption[] => [
    { value: "scenario", label: t("controlPanel.ui.gallery.paperViewScenario") },
    { value: "preview", label: t("controlPanel.ui.gallery.paperViewPreview") },
  ];
  return (
    <>
      <ChoiceGroup
        label={t("controlPanel.ui.gallery.paperChoiceTall")}
        options={options()}
        value={tall()}
        columns={2}
        columnsSplit={2}
        height="tall"
        onChange={setTall}
      />
      <ChoiceGroup
        label={t("controlPanel.ui.gallery.paperChoiceComfortable")}
        options={options()}
        value={comfortable()}
        columns={2}
        columnsSplit={2}
        height="comfortable"
        onChange={setComfortable}
      />
    </>
  );
};

/** The inline choice: the label and its muted note on the left, two options 160 px wide on the right (SX-78). */
const InlineChoiceSample: Component = () => {
  const { t } = useTranslator();
  const [unit, setUnit] = createSignal("mmHg");
  const text = (): LabelWithNote => splitLabelNote(t("controlPanel.ui.gallery.paperChoiceInline"));
  return (
    <ChoiceGroup
      label={text().label}
      labelNote={text().note}
      options={[
        { value: "mmHg", label: t("controlPanel.shell.mmHg") },
        { value: "kPa", label: t("controlPanel.shell.kPa") },
      ]}
      value={unit()}
      columns={2}
      columnsSplit={2}
      inline
      onChange={setUnit}
    />
  );
};

/**
 * The choice group, compact, as 2 x 2 (4 in a row from --wide) with a disabled option, as 3 columns
 * (LK-04, LK-10), as one row with a muted line, chosen (SX-34), as two options of fixed height (SX-61, SX-65) and
 * as an inline row beside its label (SX-78).
 */
export const PaperChoiceSamples: Component = () => {
  const { t } = useTranslator();
  const [model, setModel] = createSignal("a");
  const [view, setView] = createSignal("scenario");
  const models = (): readonly ChoiceOption[] => [
    { value: "a", label: t("controlPanel.ui.gallery.paperModelA") },
    { value: "b", label: t("controlPanel.ui.gallery.paperModelB"), disabled: true },
    { value: "c", label: t("controlPanel.ui.gallery.paperModelC") },
    { value: "d", label: t("controlPanel.ui.gallery.paperModelD") },
  ];
  const views = (): readonly ChoiceOption[] => [
    { value: "scenario", label: t("controlPanel.ui.gallery.paperViewScenario") },
    { value: "preview", label: t("controlPanel.ui.gallery.paperViewPreview") },
    { value: "extras", label: t("controlPanel.ui.gallery.paperViewExtras") },
  ];
  return (
    <div class={classNames([styles["paperBlock"], styles["paperBlockWide"]])}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperChoices")}</h3>
      <ChoiceGroup
        label={t("controlPanel.ui.gallery.paperChoiceModels")}
        options={models()}
        value={model()}
        columns={2}
        columnsSplit={2}
        columnsWide={4}
        compact
        onChange={setModel}
      />
      <RowChoiceSample />
      <ChoiceGroup
        label={t("controlPanel.ui.gallery.paperChoiceViews")}
        options={views()}
        value={view()}
        columns={3}
        columnsSplit={3}
        onChange={setView}
      />
      <HeightChoiceSamples />
      <InlineChoiceSample />
    </div>
  );
};
