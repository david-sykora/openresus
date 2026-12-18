import type { FastifyHelmetOptions } from "@fastify/helmet";

const SECURE_PROTOCOL = "https:";

/**
 * Tells whether every public origin is served over TLS. Only then may the browser upgrade
 * insecure requests: on a plain-HTTP origin such as `http://openresus.local` the upgrade would
 * send every asset and API request to a port that does not speak TLS.
 *
 * @param publicOrigins - Origins of `PUBLIC_ORIGIN` (scheme, host and port).
 * @returns `true` when the list is not empty and every origin uses `https:`.
 */
export function allOriginsSecure(publicOrigins: readonly string[]): boolean {
  return (
    publicOrigins.length > 0 &&
    publicOrigins.every((origin) => new URL(origin).protocol === SECURE_PROTOCOL)
  );
}

const SELF = "'self'";

/**
 * `Cross-Origin-Resource-Policy` with analytics on. Helmet's default `same-origin` keeps the
 * replay player of the analytics instance from loading the device pictures of a recording; with
 * `same-site` a player on a subdomain of the same site (`analytics.example.org` next to
 * `example.org`) may load them, every other site still may not (AN-03).
 */
const ANALYTICS_RESOURCE_POLICY = "same-site";

/**
 * Options of the helmet plugin: the defaults of helmet, with the Content Security Policy
 * directive `upgrade-insecure-requests` kept only when every public origin uses `https:`.
 * When the operator switched analytics on, `script-src` and `connect-src` also allow the
 * origin of the analytics scripts and nothing else is added to the policy (AN-03); the
 * `Cross-Origin-Resource-Policy` header then is `same-site` instead of `same-origin`, so that the
 * replay player of an analytics instance on the same site can show the device pictures.
 *
 * @param publicOrigins - Origins of `PUBLIC_ORIGIN`.
 * @param analyticsOrigin - Origin of the analytics tracker, when analytics is on.
 * @returns The options for `@fastify/helmet`.
 */
export function createHelmetOptions(
  publicOrigins: readonly string[],
  analyticsOrigin?: string,
): FastifyHelmetOptions {
  const secure = allOriginsSecure(publicOrigins);
  if (analyticsOrigin === undefined) {
    return secure
      ? {}
      : {
          contentSecurityPolicy: {
            useDefaults: true,
            directives: { "upgrade-insecure-requests": null },
          },
        };
  }
  return {
    crossOriginResourcePolicy: { policy: ANALYTICS_RESOURCE_POLICY },
    contentSecurityPolicy: {
      useDefaults: true,
      directives: {
        "script-src": [SELF, analyticsOrigin],
        "connect-src": [SELF, analyticsOrigin],
        ...(secure ? {} : { "upgrade-insecure-requests": null }),
      },
    },
  };
}
