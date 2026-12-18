/**
 * The Chromium switch that makes one origin reach another server: every connection the
 * browser opens to the host and port of `browserOrigin` goes to the host and port of `serverOrigin`
 * instead. The page keeps `browserOrigin` as its origin, so join links, QR codes and the
 * loopback hint are the same in every worker, while nothing has to listen on that port.
 *
 * Unlike `BrowserContext.route`, it works below the page's network stack, so it adds no round
 * trip to a request, covers WebSockets (also the ones `routeWebSocket` connects to the server) and
 * every page of every context; connections to other hosts and ports are not touched.
 *
 * @param browserOrigin - Origin the pages use, for example `http://127.0.0.1:4173`.
 * @param serverOrigin - Origin of the server that answers, for example `http://127.0.0.1:41000`.
 */
export function hostMappingArgument(browserOrigin: string, serverOrigin: string): string {
  return `--host-resolver-rules=MAP ${new URL(browserOrigin).host} ${new URL(serverOrigin).host}`;
}
