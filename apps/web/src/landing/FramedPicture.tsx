import { createMemo } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { useThemeChoice } from "../theme/theme-choice.js";
import { EnlargeablePicture } from "./EnlargeablePicture.js";
import styles from "./FramedPicture.module.css";
import { LazyPicture } from "./LazyPicture.js";
import { FRAMED_PICTURE_SIZES } from "./picture-sizes.js";
import { pictureLocaleOf, viewSource } from "./pictures.js";

import type { LandingView, PictureSource } from "./pictures.js";
import type { Component } from "solid-js";

/** Props of {@link FramedPicture}. */
export interface FramedPictureProps {
  /** The view of the app the picture shows. */
  readonly view: LandingView;
  /** Meaningful text alternative of the picture. */
  readonly alt: string;
}

/**
 * The picture of a view in the paper plain frame: a 16:10 box with a hairline edge, 8 px corners and the
 * soft surface while the picture loads, no window bar and no lamps (LL-24). The whole box is the button
 * that enlarges the picture and carries the magnifier badge. The frame, the box and the picture follow
 * the theme and the language of the app through the app's own choice (LN-20); the box and the explicit
 * size avoid layout shift (LL-32).
 */
export const FramedPicture: Component<FramedPictureProps> = (props) => {
  const translator = useTranslator();
  const { theme } = useThemeChoice();
  const source = createMemo<PictureSource>(() =>
    viewSource(props.view, { theme: theme(), locale: pictureLocaleOf(translator.locale) }),
  );
  return (
    <figure class={styles["frame"]}>
      <EnlargeablePicture source={source()} alt={props.alt}>
        <LazyPicture source={source()} sizes={FRAMED_PICTURE_SIZES} alt={props.alt} />
      </EnlargeablePicture>
    </figure>
  );
};
