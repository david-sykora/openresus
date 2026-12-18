const BINARY_EXTENSIONS: ReadonlySet<string> = new Set([
  "png",
  "webp",
  "jpg",
  "jpeg",
  "gif",
  "ico",
  "mp3",
  "ogg",
  "wav",
  "woff",
  "woff2",
  "ttf",
  "otf",
  "pdf",
  "zip",
  "gz",
  "mp4",
  "webm",
]);

function extensionOf(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

/** True for a file that the check skips because it is not text (decided by its extension). */
export function isBinaryPath(path: string): boolean {
  return BINARY_EXTENSIONS.has(extensionOf(path));
}

/** True for a Markdown file. */
export function isMarkdownPath(path: string): boolean {
  return extensionOf(path) === "md";
}

/** The extension of a path without the dot, lower case; empty when there is none. */
export function fileExtension(path: string): string {
  return extensionOf(path);
}
