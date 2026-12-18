import { For } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../../i18n/translator-context.js";
import { ChoiceGroup } from "../../ui/ChoiceGroup.js";
import { splitLabelNote } from "../../ui/label-note.js";
import { unitChange, unitOptions } from "../shell/unit-options.js";
import { useUnits } from "../shell/units-store.js";
import { MoreSection } from "./MoreSection.js";
import styles from "./units-section.module.css";

import type { LabelWithNote } from "../../ui/label-note.js";
import type { Units } from "../shell/units-store.js";
import type { Component } from "solid-js";

/** One choice of the section: which unit it sets and its name, split from the measurement in brackets. */
interface UnitChoice extends LabelWithNote {
  readonly id: keyof Units;
}

/** One choice from the catalogue text of its name, split once into the name and the note (SX-78). */
function choiceOf(id: keyof Units, text: string): UnitChoice {
  return { id, ...splitLabelNote(text) };
}

/** The three choices in the words of the catalogue (SX-78). */
function unitChoices(t: Translator["t"]): readonly UnitChoice[] {
  return [
    choiceOf("etco2", t("controlPanel.preparation.unitsEtco2")),
    choiceOf("temperature", t("controlPanel.preparation.unitsTemperature")),
    choiceOf("bloodPressure", t("controlPanel.preparation.unitsPressure")),
  ];
}

/**
 * "Units in this panel" (SX-78): EtCO2, body temperature and blood pressure as three rows, each the
 * label (its measurement in brackets muted) and the choice of two units on the right. A choice is
 * kept in this browser at once, in the storage the run screen reads, so it shows there afterwards
 * (PV-10); the units of the monitor's own screen come from its profile.
 */
export const UnitsSection: Component = () => {
  const { t } = useTranslator();
  const store = useUnits();
  return (
    <MoreSection title={t("controlPanel.preparation.unitsTitle")}>
      <For each={unitChoices(t)}>
        {(choice) => (
          <ChoiceGroup
            label={choice.label}
            labelNote={choice.note}
            options={unitOptions(t, choice.id)}
            value={store.units()[choice.id]}
            columns={2}
            columnsSplit={2}
            inline
            onChange={(value) => {
              store.update(unitChange(choice.id, value));
            }}
          />
        )}
      </For>
      <p class={styles["note"]}>{t("controlPanel.preparation.unitsNote")}</p>
    </MoreSection>
  );
};
