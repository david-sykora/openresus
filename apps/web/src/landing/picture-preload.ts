import type { PictureSource } from "./pictures.js";

/**
 * Starts the download of a picture without showing it (LN-20, LN-22): an image object with the
 * same `srcset` and `sizes` as the `<img>` that will show it, so the browser fetches the file the
 * `<img>` would choose, and only that one.
 *
 * @param source - The picture.
 * @param sizes - The `sizes` the `<img>` has.
 * @param onReady - Called when the file has loaded.
 * @param onFailed - Called when the file could not be fetched.
 * @returns A function that drops the interest in the result (the download may still finish).
 */
export function preloadPicture(
  source: PictureSource,
  sizes: string,
  onReady: () => void,
  onFailed: () => void = () => undefined,
): () => void {
  const image = new Image();
  let wanted = true;
  image.onload = (): void => {
    if (wanted) {
      onReady();
    }
  };
  image.onerror = (): void => {
    if (wanted) {
      onFailed();
    }
  };
  image.sizes = sizes;
  image.srcset = source.srcset;
  image.src = source.src;
  return (): void => {
    wanted = false;
  };
}

/**
 * A preloader that fetches each picture once: the first call with a `srcset` starts it, the next
 * ones with the same `srcset` do nothing (hovering a tab again does not ask again).
 */
export function createIntentPreloader(): (source: PictureSource, sizes: string) => void {
  const started = new Set<string>();
  return (source: PictureSource, sizes: string): void => {
    if (started.has(source.srcset)) {
      return;
    }
    started.add(source.srcset);
    preloadPicture(source, sizes, () => undefined);
  };
}
