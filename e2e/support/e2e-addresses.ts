/** Loopback address that every server of the end-to-end setup listens on. */
export const E2E_HOST = "127.0.0.1";

/**
 * Port of the origin the browser sees. Nothing listens on it: every worker routes the requests of
 * its pages to its own preview server (`browser-routing.ts`), so all pages share this origin and
 * join links, QR codes and the loopback hint are the same in every worker.
 */
export const PREVIEW_PORT = 4173;

/** Origin of the web app as the browser sees it; it is also the `PUBLIC_ORIGIN` of every session server. */
export const PREVIEW_ORIGIN = `http://${E2E_HOST}:${String(PREVIEW_PORT)}`;
