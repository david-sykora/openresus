import { SessionCodeSchema } from "@openresus/protocol";
import type { SessionCode } from "@openresus/protocol";

/** A scheme with `://`, for example `http://`. */
const SCHEME_PREFIX = /^[a-z][a-z0-9+.-]*:\/\//iu;

/** A host with an optional port, an IPv6 literal in brackets included; no user information. */
const HOST = /^[\w.:[\]-]*$/u;

/** The path segment that introduces a session code, `/d/<code>` (the route of the device picker). */
const DEVICE_SEGMENT = "d";

/** Cuts the value at the first `#` and then at the first `?`, so only scheme, host and path remain. */
function withoutQueryAndFragment(value: string): string {
  const [beforeFragment = ""] = value.split("#", 1);
  const [beforeQuery = ""] = beforeFragment.split("?", 1);
  return beforeQuery;
}

/** The path segments of a link (`["", "d", "<code>", ...]`), or nothing when the host is not one. */
function pathSegments(link: string): readonly string[] | undefined {
  const rest = link.replace(SCHEME_PREFIX, "");
  const pathStart = rest.indexOf("/");
  if (pathStart < 0 || !HOST.test(rest.slice(0, pathStart))) {
    return undefined;
  }
  return rest.slice(pathStart).split("/");
}

/** What may follow the code: nothing, a trailing slash, a device id, or a device id and a trailing slash. */
function isDeviceIdAndSlash(rest: readonly string[]): boolean {
  return rest.length <= 1 || (rest.length === 2 && rest[0] !== "" && rest[1] === "");
}

function codeOfLink(value: string): SessionCode | undefined {
  const segments = pathSegments(withoutQueryAndFragment(value));
  if (segments === undefined) {
    return undefined;
  }
  const [root, marker, code = "", ...rest] = segments;
  if (root !== "" || marker?.toLowerCase() !== DEVICE_SEGMENT || !isDeviceIdAndSlash(rest)) {
    return undefined;
  }
  const parsed = SessionCodeSchema.safeParse(code);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The session code of a value typed or scanned into the "Connect a device" field, or nothing (LN-29).
 * A valid code is returned as is (upper-cased). Otherwise the value is read as a device link,
 * case-insensitively: an optional scheme with `://`, an optional host with an optional port, the path
 * `/d/<code>`, optionally one more segment (a device id, which is ignored), a trailing `/`, a `?query`
 * and a `#fragment`. This is the only place that reads such a link; nothing opens it.
 *
 * @param value - The field value.
 */
export function sessionCodeFromFieldValue(value: string): SessionCode | undefined {
  const trimmed = value.trim();
  const bare = SessionCodeSchema.safeParse(trimmed);
  return bare.success ? bare.data : codeOfLink(trimmed);
}
