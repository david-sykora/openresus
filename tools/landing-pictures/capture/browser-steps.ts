import type { PixelBounds } from "../src/crop-bounds.js";

/**
 * The steps that run inside the browser page of the codec. Each function is sent to
 * the page whole, so it holds everything it uses; the picture they work on is the canvas whose 2d
 * context is the window property `landingContext`.
 */

/** The colour a distance is measured from. */
export interface KeyColour {
  readonly red: number;
  readonly green: number;
  readonly blue: number;
}

/** What the browser needs to encode the current picture. */
export interface EncodeRequest {
  readonly width: number;
  readonly height: number;
  readonly quality: number;
  readonly opaque: boolean;
}

/** Runs in the browser: decodes a PNG into the canvas the other steps work on. */
export async function loadInBrowser(png: string): Promise<unknown> {
  const response = await fetch(`data:image/png;base64,${png}`);
  const bitmap = await createImageBitmap(await response.blob());
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    throw new Error("The canvas has no 2d context.");
  }
  context.drawImage(bitmap, 0, 0);
  Reflect.set(window, "landingContext", context);
  return { width: canvas.width, height: canvas.height };
}

/** Runs in the browser: the alpha channel of the picture, one byte per pixel. */
export function readAlphaInBrowser(): unknown {
  const context: unknown = Reflect.get(window, "landingContext");
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error("No picture is loaded.");
  }
  const { width, height } = context.canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const bytes = Uint8Array.from(
    { length: width * height },
    (_value, pixel) => data.at(pixel * 4 + 3) ?? 0,
  );
  let binary = "";
  const chunk = 0x8000;
  for (let start = 0; start < bytes.length; start += chunk) {
    binary += String.fromCharCode(...bytes.subarray(start, start + chunk));
  }
  return { width, height, bytes: btoa(binary) };
}

/**
 * Runs in the browser: how far each pixel is from the key colour, one byte per pixel; a pixel that
 * is not opaque belongs to the backdrop whatever colour it holds, so its distance is 0.
 */
export function readDistanceInBrowser(key: KeyColour): unknown {
  const context: unknown = Reflect.get(window, "landingContext");
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error("No picture is loaded.");
  }
  const { width, height } = context.canvas;
  const { data } = context.getImageData(0, 0, width, height);
  const bytes = Uint8Array.from({ length: width * height }, (_value, pixel) =>
    (data.at(pixel * 4 + 3) ?? 0) < 255
      ? 0
      : Math.max(
          Math.abs((data.at(pixel * 4) ?? 0) - key.red),
          Math.abs((data.at(pixel * 4 + 1) ?? 0) - key.green),
          Math.abs((data.at(pixel * 4 + 2) ?? 0) - key.blue),
        ),
  );
  let binary = "";
  const chunk = 0x8000;
  for (let start = 0; start < bytes.length; start += chunk) {
    binary += String.fromCharCode(...bytes.subarray(start, start + chunk));
  }
  return { width, height, bytes: btoa(binary) };
}

/** Runs in the browser: the average colour of a 6 x 6 block in each corner of the picture. */
export function readCornersInBrowser(): unknown {
  const context: unknown = Reflect.get(window, "landingContext");
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error("No picture is loaded.");
  }
  const block = 6;
  const { width, height } = context.canvas;
  const places = [
    [0, 0],
    [width - block, 0],
    [0, height - block],
    [width - block, height - block],
  ];
  const corners = places.map(([left, top]) => {
    const { data } = context.getImageData(left ?? 0, top ?? 0, block, block);
    const mean = (channel: number): number =>
      Math.round(
        Array.from(
          { length: block * block },
          (_value, pixel) => data.at(pixel * 4 + channel) ?? 0,
        ).reduce((sum, value) => sum + value, 0) /
          (block * block),
      );
    return { red: mean(0), green: mean(1), blue: mean(2) };
  });
  return { corners };
}

/** Runs in the browser: sets the alpha channel of the picture to the smaller of its own and the mask. */
export function applyAlphaInBrowser(mask: string): void {
  const context: unknown = Reflect.get(window, "landingContext");
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error("No picture is loaded.");
  }
  const bytes = Uint8Array.from(atob(mask), (character) => character.charCodeAt(0));
  const { width, height } = context.canvas;
  const image = context.getImageData(0, 0, width, height);
  for (let pixel = 0; pixel < bytes.length; pixel += 1) {
    const alpha = Math.min(image.data.at(pixel * 4 + 3) ?? 0, bytes.at(pixel) ?? 0);
    image.data.fill(alpha, pixel * 4 + 3, pixel * 4 + 4);
  }
  context.putImageData(image, 0, 0);
}

/** Runs in the browser: keeps only the part of the picture inside `bounds`. */
export function cropInBrowser(bounds: PixelBounds): unknown {
  const context: unknown = Reflect.get(window, "landingContext");
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error("No picture is loaded.");
  }
  const cropped = document.createElement("canvas");
  cropped.width = bounds.width;
  cropped.height = bounds.height;
  const target = cropped.getContext("2d", { willReadFrequently: true });
  if (target === null) {
    throw new Error("The canvas has no 2d context.");
  }
  target.drawImage(
    context.canvas,
    bounds.left,
    bounds.top,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height,
  );
  Reflect.set(window, "landingContext", target);
  return { width: cropped.width, height: cropped.height };
}

/**
 * Runs in the browser: scales the picture to the size in steps of at most one half, so a large
 * screenshot keeps its text sharp, and encodes it as WebP.
 */
export async function encodeInBrowser(request: EncodeRequest): Promise<unknown> {
  const context: unknown = Reflect.get(window, "landingContext");
  if (!(context instanceof CanvasRenderingContext2D)) {
    throw new Error("No picture is loaded.");
  }
  const drawAt = (source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement => {
    const next = document.createElement("canvas");
    next.width = width;
    next.height = height;
    const nextContext = next.getContext("2d", { alpha: !request.opaque });
    if (nextContext === null) {
      throw new Error("The canvas has no 2d context.");
    }
    nextContext.imageSmoothingEnabled = true;
    nextContext.imageSmoothingQuality = "high";
    nextContext.drawImage(source, 0, 0, width, height);
    return next;
  };
  let current: HTMLCanvasElement = context.canvas;
  // Half the size at a time while the picture is more than twice the size asked for.
  while (current.width / 2 >= request.width) {
    current = drawAt(current, Math.ceil(current.width / 2), Math.ceil(current.height / 2));
  }
  current = drawAt(current, request.width, request.height);
  const blob = await new Promise<Blob | null>((resolve) => {
    current.toBlob(resolve, "image/webp", request.quality);
  });
  if (blob?.type !== "image/webp") {
    throw new Error("The browser cannot encode WebP.");
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunk = 0x8000;
  for (let start = 0; start < bytes.length; start += chunk) {
    binary += String.fromCharCode(...bytes.subarray(start, start + chunk));
  }
  return { base64: btoa(binary) };
}
