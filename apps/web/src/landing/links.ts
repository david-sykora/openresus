/** A host a tablet on the network cannot open. */
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "::1"] as const;

/**
 * Absolute link a device opens to join the session (`https://<host>/d/<code>`).
 *
 * @param origin - The page origin, including the scheme and port.
 * @param code - The session code.
 */
export function deviceJoinLink(origin: string, code: string): string {
  return `${origin}/d/${code}`;
}

/**
 * The same device link with sound left off (`?sound=off`).
 *
 * @param link - An absolute device link.
 */
export function silentDeviceLink(link: string): string {
  const url = new URL(link);
  url.searchParams.set("sound", "off");
  return url.toString();
}

/**
 * Link of one device model (`/d/<code>/<deviceId>`).
 *
 * @param origin - The page origin.
 * @param code - The session code.
 * @param deviceId - The device model id.
 */
export function modelJoinLink(origin: string, code: string, deviceId: string): string {
  return `${origin}/d/${code}/${deviceId}`;
}

/**
 * The link of the monitor model of the session, which the QR code, the shown link and "Open device"
 * use. Without a model (a registry without a monitor) it is the plain device link of
 * the session.
 *
 * @param origin - The page origin.
 * @param code - The session code.
 * @param deviceId - The monitor model of the session, if there is one.
 */
export function sessionModelLink(
  origin: string,
  code: string,
  deviceId: string | undefined,
): string {
  return deviceId === undefined
    ? deviceJoinLink(origin, code)
    : modelJoinLink(origin, code, deviceId);
}

/**
 * Path of the instructor link. The token is the fragment, never a query parameter.
 *
 * @param sessionId - The session id.
 * @param token - The instructor token. Never logged.
 */
export function controlPath(sessionId: string, token: string): string {
  return `/control/${sessionId}#t=${token}`;
}

/**
 * Path of the session setup step after "New training".
 *
 * @param sessionId - The session id.
 * @param token - The instructor token. Never logged.
 */
export function controlSetupPath(sessionId: string, token: string): string {
  return `/control/${sessionId}/setup#t=${token}`;
}

/**
 * Absolute instructor link. The token stays in the fragment.
 *
 * @param origin - The page origin.
 * @param sessionId - The session id.
 * @param token - The instructor token. Never logged.
 */
export function controlLink(origin: string, sessionId: string, token: string): string {
  return `${origin}${controlPath(sessionId, token)}`;
}

/**
 * Whether a tablet on the network cannot open `hostname`.
 *
 * @param hostname - `location.hostname`, without a port and without brackets.
 */
export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.some((host) => host === hostname);
}
