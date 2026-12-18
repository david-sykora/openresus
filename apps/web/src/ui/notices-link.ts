/** Path of the licences of the bundled packages and fonts; the production build writes the file. */
export const NOTICES_PATH = "/THIRD-PARTY-NOTICES.txt";

/**
 * The full address of the notices. With a scheme the link opens in a new tab, so it does not go
 * through the router and the running session stays open.
 *
 * @param origin - The origin the app was loaded from.
 */
export function noticesUrl(origin: string): string {
  return new URL(NOTICES_PATH, origin).href;
}
