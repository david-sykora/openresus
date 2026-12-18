/** Raised for invalid usage or a configuration the command cannot work with (exit code 2). */
export class LayoutCodegenError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LayoutCodegenError";
  }
}

/**
 * Raised when the layout SVG cannot be turned into a layout (exit code 1): malformed
 * document, unsupported or invalid geometry. The message does not name the element;
 * the caller that knows the element ID adds it.
 */
export class LayoutSvgError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LayoutSvgError";
  }
}
