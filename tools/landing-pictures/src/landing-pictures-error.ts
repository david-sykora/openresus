/** A picture of the landing set is invalid or cannot be made; the message says which and why. */
export class LandingPicturesError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "LandingPicturesError";
  }
}
