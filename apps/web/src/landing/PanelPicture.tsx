import { createSignal } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../i18n/translator-context.js";
import { useThemeChoice } from "../theme/theme-choice.js";
import { ChoiceGroup } from "../ui/ChoiceGroup.js";
import { FramedPicture } from "./FramedPicture.js";
import { createIntentPreloader } from "./picture-preload.js";
import { FRAMED_PICTURE_SIZES } from "./picture-sizes.js";
import { PANEL_VIEWS, pictureLocaleOf, viewSource } from "./pictures.js";

import type { PanelView } from "./pictures.js";
import type { Component } from "solid-js";

/** Translates one key. */
type Translate = Translator["t"];

function panelOptionLabel(t: Translate, id: PanelView): string {
  switch (id) {
    case "panel-patient":
      return t("landing.steps.pictures.tabPatient");
    case "panel-devices":
      return t("landing.steps.pictures.tabDevices");
    case "panel-scenario":
      return t("landing.steps.pictures.tabScenario");
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

function panelAlt(t: Translate, id: PanelView): string {
  switch (id) {
    case "panel-patient":
      return t("landing.steps.pictures.panelPatient");
    case "panel-devices":
      return t("landing.steps.pictures.panelDevices");
    case "panel-scenario":
      return t("landing.steps.pictures.panelScenario");
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

/** The view an option value names; the option values are the view ids. */
function panelViewOf(value: string, fallback: PanelView): PanelView {
  return PANEL_VIEWS.find((id) => id === value) ?? fallback;
}

/**
 * Step 3 (LL-27): the picture of a control panel view in the plain frame, with the selector under it, a
 * radio group of Patient / Devices / Scenario in three equal columns at every width. Choosing changes
 * only the picture and its alt text. An option that the visitor hovers or focuses fetches its picture
 * before it is chosen (LL-28); the picture on screen stays until the chosen one is ready (LN-20).
 */
export const PanelPicture: Component = () => {
  const translator = useTranslator();
  const { t } = translator;
  const { theme } = useThemeChoice();
  const [chosen, setChosen] = createSignal<PanelView>("panel-patient");
  const fetchOnIntent = createIntentPreloader();
  return (
    <>
      <FramedPicture view={chosen()} alt={panelAlt(t, chosen())} />
      <ChoiceGroup
        label={t("landing.steps.pictures.panelSwitch")}
        columns={3}
        columnsSplit={3}
        compact
        value={chosen()}
        options={PANEL_VIEWS.map((id) => ({ value: id, label: panelOptionLabel(t, id) }))}
        onChange={(value) => {
          setChosen(panelViewOf(value, chosen()));
        }}
        onIntent={(value) => {
          const source = viewSource(panelViewOf(value, chosen()), {
            theme: theme(),
            locale: pictureLocaleOf(translator.locale),
          });
          fetchOnIntent(source, FRAMED_PICTURE_SIZES);
        }}
      />
    </>
  );
};
