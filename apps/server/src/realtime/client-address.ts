/**
 * Finds the address of the client behind a socket, the way the HTTP routes do
 * (Fastify `trustProxy`): with `trustProxy` off it is the socket address and
 * forwarded headers are ignored (a client could write anything into them);
 * with a number of trusted proxy hops it is the entry of `X-Forwarded-For`
 * that many hops before the socket address, or the first entry when the
 * header is shorter.
 *
 * @param socketAddress - Address of the TCP peer.
 * @param forwardedFor - Value of the `X-Forwarded-For` header, if any (repeated headers joined with `,`).
 * @param trustProxy - `false`, or the number of trusted proxy hops (at least 1).
 * @returns The address to use as the rate limit key.
 */
export function resolveClientAddress(
  socketAddress: string,
  forwardedFor: string | undefined,
  trustProxy: false | number,
): string {
  if (trustProxy === false || forwardedFor === undefined) {
    return socketAddress;
  }
  const forwarded = forwardedFor
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .reverse();
  const addresses = [socketAddress, ...forwarded];
  return addresses.at(Math.min(trustProxy, addresses.length - 1)) ?? socketAddress;
}
