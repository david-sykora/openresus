import { Show, createEffect, createSignal, onCleanup, onMount, untrack } from "solid-js";

import { classNames } from "../ui/class-names.js";
import styles from "./LazyPicture.module.css";
import { preloadPicture } from "./picture-preload.js";

import type { PictureSource } from "./pictures.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link LazyPicture}. */
export interface LazyPictureProps {
  /** The picture that is wanted now; a change swaps it (LN-20). */
  readonly source: PictureSource;
  /** `sizes` that match the real width of the picture at every breakpoint (LN-21). */
  readonly sizes: string;
  /** Text alternative; it is shown in the box when the picture fails to load (LN-23). */
  readonly alt: string;
  /** Extra class of the image, for a device picture that has its own fit. */
  readonly imageClass?: string | undefined;
}

/** Reports `true` once the box that `setBox` is given has been in the viewport (LN-22). */
function createVisibility(): readonly [Accessor<boolean>, (element: HTMLElement) => void] {
  const [visible, setVisible] = createSignal(false);
  const watch = (element: HTMLElement): void => {
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(element);
    onCleanup(() => {
      observer.disconnect();
    });
  };
  return [visible, watch];
}

/** The source that is on screen and whether the file of a changed subject failed to load. */
interface ShownSource {
  readonly shown: Accessor<PictureSource | undefined>;
  readonly swapFailed: Accessor<boolean>;
}

/**
 * The source that is on screen: the first wanted source as soon as the box is in view, and after
 * that a changed source only when its file has loaded in the background, so the old picture stays
 * until the new one is ready (LN-20). When the file of another subject (a tab) cannot be fetched,
 * `swapFailed` is true and the box shows the alt text of the new one (LN-23); a theme or a language
 * toggle keeps the old picture, which shows the same thing. A later success clears the failure.
 */
function createShownSource(
  wanted: Accessor<PictureSource>,
  sizes: Accessor<string>,
  visible: Accessor<boolean>,
): ShownSource {
  const [shown, setShown] = createSignal<PictureSource | undefined>(undefined);
  const [swapFailed, setSwapFailed] = createSignal(false);
  createEffect(() => {
    const next = wanted();
    if (!visible()) {
      return;
    }
    const current = untrack(shown);
    if (current === undefined) {
      setShown(next);
    } else if (current.srcset === next.srcset) {
      setSwapFailed(false);
    } else {
      setSwapFailed(false);
      const drop = preloadPicture(
        next,
        untrack(sizes),
        () => {
          setShown(next);
        },
        () => {
          setSwapFailed(current.subject !== next.subject);
        },
      );
      onCleanup(drop);
    }
  });
  return { shown, swapFailed };
}

/**
 * A picture that is requested only when its box is in the viewport and loads in the viewport's
 * own width: `srcset` and `sizes`, explicit `width` and `height`, `decoding="async"` and
 * `loading="lazy"` (LN-21, LN-22). Nothing is requested before the box scrolls into view. The box
 * is `--color-soft` while the file loads and the picture fades in (LN-23); a file that fails shows
 * the alt text in the box. The box says whether its picture is on screen (`data-loaded`), so an
 * owner with a frameless box can drop the surface once it is (LL-25). When `source` changes after
 * the first picture is shown (a theme or a language toggle), the new file loads in the background and
 * replaces the old picture only when it is ready, so there is no blank frame (LN-20).
 */
export const LazyPicture: Component<LazyPictureProps> = (props) => {
  const [visible, watch] = createVisibility();
  const { shown, swapFailed } = createShownSource(
    () => props.source,
    () => props.sizes,
    visible,
  );
  const [loaded, setLoaded] = createSignal(false);
  const [imageFailed, setImageFailed] = createSignal(false);
  const failed = (): boolean => imageFailed() || swapFailed();
  let box: HTMLDivElement | undefined;
  onMount(() => {
    if (box !== undefined) {
      watch(box);
    }
  });
  return (
    <div
      class={styles["box"]}
      data-loaded={loaded() && !failed() ? "true" : "false"}
      ref={(element) => {
        box = element;
      }}
    >
      <img
        class={classNames([
          styles["image"],
          loaded() && !failed() ? styles["imageLoaded"] : undefined,
          props.imageClass,
        ])}
        srcset={shown()?.srcset}
        src={shown()?.src}
        sizes={props.sizes}
        alt={props.alt}
        width={props.source.width}
        height={props.source.height}
        loading="lazy"
        decoding="async"
        onLoad={() => {
          setLoaded(true);
          setImageFailed(false);
        }}
        onError={() => {
          setImageFailed(true);
        }}
      />
      <Show when={failed()}>
        <span class={styles["failed"]} aria-hidden="true">
          {props.alt}
        </span>
      </Show>
    </div>
  );
};
