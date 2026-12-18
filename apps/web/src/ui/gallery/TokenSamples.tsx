import { For } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import tokensCss from "../../styles/tokens.css?raw";
import { classNames } from "../class-names.js";
import styles from "./Gallery.module.css";
import { SWATCH_TOKENS, parseTokenSets } from "./token-sets.js";

import type { ColourSet } from "./token-sets.js";
import type { Component } from "solid-js";

const SETS = parseTokenSets(tokensCss);

/** Keys of the radius labels. */
type RadiusKey =
  | "controlPanel.ui.gallery.radiusSm"
  | "controlPanel.ui.gallery.radiusMd"
  | "controlPanel.ui.gallery.radiusCard"
  | "controlPanel.ui.gallery.radiusPill";

/** One radius sample: its class in the gallery stylesheet and the key of its label. */
interface RadiusSample {
  readonly className: string;
  readonly key: RadiusKey;
}

const RADII: readonly RadiusSample[] = [
  { className: "radiusSm", key: "controlPanel.ui.gallery.radiusSm" },
  { className: "radiusMd", key: "controlPanel.ui.gallery.radiusMd" },
  { className: "radiusCard", key: "controlPanel.ui.gallery.radiusCard" },
  { className: "radiusPill", key: "controlPanel.ui.gallery.radiusPill" },
];

/** Props of {@link Swatches}. */
interface SwatchesProps {
  readonly title: string;
  readonly set: ColourSet;
}

/** The colour swatches of one theme, each with its token name and value. */
const Swatches: Component<SwatchesProps> = (props) => {
  return (
    <div class={styles["swatchSet"]}>
      <h3 class={styles["subheading"]}>{props.title}</h3>
      <ul class={styles["swatches"]}>
        <For each={SWATCH_TOKENS}>
          {(name) => (
            <li class={styles["swatch"]}>
              <span
                class={styles["swatchColour"]}
                style={{ "background-color": props.set.get(name) ?? "transparent" }}
              />
              <span class={styles["swatchName"]}>{name.slice(2)}</span>
              <span class={styles["swatchValue"]}>{props.set.get(name)}</span>
            </li>
          )}
        </For>
      </ul>
    </div>
  );
};

/** The radii and the type scale of the design system. */
const Shapes: Component = () => {
  const { t } = useTranslator();
  return (
    <>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.radii")}</h3>
      <div class={styles["row"]}>
        <For each={RADII}>
          {(radius) => (
            <span class={classNames([styles["radiusBox"], styles[radius.className]])}>
              {t(radius.key)}
            </span>
          )}
        </For>
      </div>
      <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.typeScale")}</h3>
      <div class={styles["typeScale"]}>
        <span class={styles["typeDisplay"]}>{t("controlPanel.ui.gallery.typeDisplay")}</span>
        <span class={styles["typeHeading"]}>{t("controlPanel.ui.gallery.typeHeading")}</span>
        <span>{t("controlPanel.ui.gallery.typeBody")}</span>
        <span class={styles["typeLabel"]}>{t("controlPanel.ui.gallery.typeLabel")}</span>
        <span class={styles["typeCaption"]}>{t("controlPanel.ui.gallery.typeCaption")}</span>
      </div>
    </>
  );
};

/** Colour swatches of both sets, the radii and the type scale. */
export const TokenSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.designSystem")}</h2>
      <div class={styles["swatchPair"]}>
        <Swatches title={t("controlPanel.ui.gallery.swatchesDark")} set={SETS.dark} />
        <Swatches title={t("controlPanel.ui.gallery.swatchesLight")} set={SETS.light} />
      </div>
      <Shapes />
    </section>
  );
};
