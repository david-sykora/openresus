import { createMemo, createSignal } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { useTranslator } from "../i18n/translator-context.js";
import { ChoiceGroup } from "../ui/ChoiceGroup.js";
import styles from "./DevicePicture.module.css";
import { EnlargeablePicture } from "./EnlargeablePicture.js";
import { LazyPicture } from "./LazyPicture.js";
import { createIntentPreloader } from "./picture-preload.js";
import { deviceSizes } from "./picture-sizes.js";
import { DEVICES, deviceAspect, deviceSource } from "./pictures.js";

import type { LandingDevice, PictureSource } from "./pictures.js";
import type { Component } from "solid-js";

/** Translates one key. */
type Translate = Translator["t"];

function deviceName(t: Translate, id: LandingDevice): string {
  switch (id) {
    case "c3":
      return t("device.monitorC3.name");
    case "l15":
      return t("device.monitorL15.name");
    case "b8":
      return t("device.monitorB8.name");
    case "d3":
      return t("device.monitorD3.name");
    case "g1":
      return t("device.monitorG1.name");
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

function deviceAlt(t: Translate, id: LandingDevice): string {
  switch (id) {
    case "c3":
      return t("landing.steps.pictures.deviceC3");
    case "l15":
      return t("landing.steps.pictures.deviceL15");
    case "b8":
      return t("landing.steps.pictures.deviceB8");
    case "d3":
      return t("landing.steps.pictures.deviceD3");
    case "g1":
      return t("landing.steps.pictures.deviceG1");
    default: {
      const unexpected: never = id;
      return unexpected;
    }
  }
}

/** The device an option value names; the option values are the device ids. */
function deviceOf(value: string, fallback: LandingDevice): LandingDevice {
  return DEVICES.find((id) => id === value) ?? fallback;
}

/**
 * Step 2 (LL-25, LL-26): the device picture in a frameless box of fixed height, with the model selector
 * under it, a radio group of MonitorC3 / MonitorL15 / MonitorB8 / MonitorD3 / MonitorG1, compact and
 * dense, in rows of three (3 + 2) until `--wide` and one row of five from it. Five columns
 * between 1100 and 1359 px would be about 78 to 102 px wide,
 * too narrow for the check icon and a model name on one line, so the 3 + 2 keeps the larger option
 * there; from `--wide` and on a phone an option is about 100 px wide and the dense (12 px) label keeps
 * the name on one line. Choosing changes only the image and its alt text, never the size of the box. A
 * front is transparent around the device and has no gap to the lower edge of the box; the
 * picture of MonitorG1, which has no front art, is its screen. An option that the visitor hovers or focuses
 * fetches its picture before it is chosen; no other picture of the options is requested (LL-28).
 */
export const DevicePicture: Component = () => {
  const { t } = useTranslator();
  const [chosen, setChosen] = createSignal<LandingDevice>("c3");
  const fetchOnIntent = createIntentPreloader();
  const source = createMemo<PictureSource>(() => deviceSource(chosen()));
  return (
    <>
      <div class={styles["box"]} id="landing-device-box">
        <EnlargeablePicture source={source()} alt={deviceAlt(t, chosen())}>
          <LazyPicture
            source={source()}
            sizes={deviceSizes(deviceAspect(chosen()))}
            alt={deviceAlt(t, chosen())}
            imageClass={styles["image"]}
          />
        </EnlargeablePicture>
      </div>
      <ChoiceGroup
        label={t("landing.steps.pictures.deviceSwitch")}
        columns={3}
        columnsSplit={3}
        columnsWide={5}
        compact
        dense
        value={chosen()}
        options={DEVICES.map((id) => ({ value: id, label: deviceName(t, id) }))}
        onChange={(value) => {
          setChosen(deviceOf(value, chosen()));
        }}
        onIntent={(value) => {
          const id = deviceOf(value, chosen());
          fetchOnIntent(deviceSource(id), deviceSizes(deviceAspect(id)));
        }}
      />
    </>
  );
};
