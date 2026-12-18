/** Raised when a screen component is used outside the screen it belongs to. */
export class ScreenError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "ScreenError";
  }
}
