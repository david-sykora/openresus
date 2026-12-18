import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { SegmentedControl } from "../SegmentedControl.js";
import { Select } from "../Select.js";
import { Stepper } from "../Stepper.js";
import { TextField } from "../TextField.js";
import { ToggleButton } from "../ToggleButton.js";
import styles from "./Gallery.module.css";

import type { SegmentOption } from "../SegmentedControl.js";
import type { SelectOption } from "../Select.js";
import type { Component } from "solid-js";

const Modes: Component = () => {
  const { t } = useTranslator();
  const [mode, setMode] = createSignal("adult");
  const options = (): readonly SegmentOption[] => [
    { value: "adult", label: t("controlPanel.ui.gallery.modeAdult") },
    { value: "child", label: t("controlPanel.ui.gallery.modeChild") },
  ];
  return (
    <>
      <SegmentedControl
        label={t("controlPanel.ui.gallery.mode")}
        value={mode()}
        onChange={setMode}
        options={options()}
      />
      <SegmentedControl
        label={t("controlPanel.ui.gallery.mode")}
        value="adult"
        disabled
        onChange={setMode}
        options={options()}
      />
    </>
  );
};

const Energies: Component = () => {
  const { t } = useTranslator();
  const [energy, setEnergy] = createSignal(120);
  const label = (): string => t("controlPanel.ui.gallery.energy");
  return (
    <>
      <Stepper label={label()} value={energy()} min={0} max={360} onChange={setEnergy} />
      <Stepper label={label()} value={0} min={0} max={360} onChange={setEnergy} />
      <Stepper label={label()} value={10} min={0} max={360} onChange={setEnergy} disabled />
    </>
  );
};

const Rhythms: Component = () => {
  const { t } = useTranslator();
  const [rhythm, setRhythm] = createSignal("sinus");
  const sinus = (): readonly SelectOption[] => [
    { value: "sinus", label: t("controlPanel.ui.gallery.rhythmSinus") },
  ];
  return (
    <>
      <Select
        id="gallery-rhythm"
        label={t("controlPanel.ui.gallery.rhythm")}
        value={rhythm()}
        onChange={setRhythm}
        options={[
          ...sinus(),
          { value: "fibrillation", label: t("controlPanel.ui.gallery.rhythmFibrillation") },
        ]}
      />
      <Select
        id="gallery-rhythm-disabled"
        label={t("controlPanel.ui.gallery.rhythm")}
        value="sinus"
        disabled
        onChange={setRhythm}
        options={sinus()}
      />
      <Select
        id="gallery-rhythm-invalid"
        label={t("controlPanel.ui.gallery.rhythm")}
        value="sinus"
        invalid
        onChange={setRhythm}
        options={sinus()}
      />
    </>
  );
};

/** The text field in its ordinary look and as the field of a code, with and without an error. */
const TextFields: Component = () => {
  const { t } = useTranslator();
  const [name, setName] = createSignal("");
  const [code, setCode] = createSignal(t("controlPanel.ui.gallery.codeFieldValue"));
  return (
    <div class={styles["fields"]}>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.textFields")}</h3>
      <TextField
        id="gallery-text"
        label={t("controlPanel.ui.gallery.textField")}
        value={name()}
        variant="text"
        onInput={setName}
      />
      <TextField
        id="gallery-code"
        label={t("controlPanel.ui.gallery.codeField")}
        value={code()}
        variant="mono"
        capitals
        onInput={setCode}
      />
      <TextField
        id="gallery-code-invalid"
        label={t("controlPanel.ui.gallery.codeFieldInvalid")}
        value=""
        variant="mono"
        invalid
        onInput={setCode}
      />
    </div>
  );
};

/** Toggles and choices in the states the gallery shows. */
export const FieldSamples: Component = () => {
  const { t } = useTranslator();
  const [on, setOn] = createSignal(true);
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.controls")}</h2>
      <div class={styles["row"]}>
        <ToggleButton label={t("controlPanel.ui.gallery.toggle")} pressed={on()} onChange={setOn} />
        <ToggleButton
          label={t("controlPanel.ui.gallery.toggle")}
          pressed={false}
          onChange={setOn}
          disabled
        />
      </div>
      <Modes />
      <Energies />
      <Rhythms />
      <TextFields />
    </section>
  );
};
