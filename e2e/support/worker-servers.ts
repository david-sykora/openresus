/**
 * The servers of one Playwright worker. Every origin is on `E2E_HOST` with a port the
 * operating system assigned; test-process helpers use these instead of module constants.
 */
export interface WorkerServers {
  /** Session server: REST and Socket.IO. */
  readonly apiOrigin: string;
  /** Clock control of the session server. */
  readonly controlOrigin: string;
  /**
   * Preview server of the shared build, which forwards `/api` and `/socket.io` to the session
   * server. The browser does not use this origin; it sees `PREVIEW_ORIGIN`.
   */
  readonly previewOrigin: string;
}
