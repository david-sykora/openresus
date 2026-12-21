# @openresus/server

The Fastify application of OpenResus: REST API, session handling, the Socket.IO gateway, SQLite
storage and the patient model runtime.

> OpenResus is a training tool, not a medical device. It must not be used for
> patient care.

## Run

To use OpenResus, run the container image ([`docker/README.md`](../../docker/README.md)); it is the
preferred way. For development, run the server from source:

```sh
cp .env.example .env     # adjust if needed; all variables are validated at start
mkdir -p data            # the folder of OPENRESUS_DB_PATH; the server does not create it
pnpm dev:server          # tsx watch, reloads on change; Ctrl+C stops it gracefully
curl http://127.0.0.1:3000/api/health
```

`pnpm dev:server` reads `.env` when it exists; real environment variables work too, and win over
`.env`. An invalid configuration prints every problem and exits with code 1.

`SIGINT` and `SIGTERM` close the server gracefully: it stops accepting connections, lets in-flight
requests finish and exits. After 10 s the remaining connections are cut off and the exit code is 1.

## Check a scenario file

```sh
pnpm scenario:check scenarios/als-adult.yaml my-scenario.yaml
```

The command checks scenario files with exactly the rules of the import in the setup of a training
(`domain/scenarios/scenario-import.ts`): the YAML source and its limits, the language rule and
`validateScenario` with the references of the patient model. It reads the files and writes nothing;
it opens no database. A problem is one line, `<file>:<line>:<column>: <code> at <path> (<values>)`
(line and column for a YAML error only), a warning has the word `warning` after the file, and the
last line of a file is `valid`, `valid with <n> warnings` or `invalid`. Exit code 0: every file is
valid; 1: a file has problems; 2: no file named, or a file is missing, unreadable or over 256 KiB.
The format is described in [`docs/scenarios/format.md`](../../docs/scenarios/format.md).

## Variables

`OPENRESUS_DB_PATH` and `PUBLIC_ORIGIN` are required; the other variables have defaults.
[`.env.example`](../../.env.example) lists all of them with their rules; the table has the ones
that need a word here.

| Variable                       | Default     | Meaning                                                                                                        |
| ------------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------- |
| `OPENRESUS_DB_PATH`            | required    | The SQLite database file. Its folder must exist.                                                               |
| `PUBLIC_ORIGIN`                | required    | The origins the browsers open, for CORS and the Socket.IO origin check (below).                                |
| `HOST`                         | `127.0.0.1` | The interface the server listens on (below).                                                                   |
| `MAX_SESSIONS_PER_IP_PER_HOUR` | 20          | Sessions one client address may create per hour.                                                               |
| `MAX_DEVICES_PER_SESSION`      | 8           | Devices one session accepts at the same time (SE-11); a socket join beyond the cap is refused with `conflict`. |
| `MAX_INSTRUCTORS_PER_SESSION`  | 4           | Instructor connections one session accepts at the same time (SE-11); refused in the same way.                  |
| `TRUST_PROXY`                  | `false`     | Number of reverse proxies in front of the server whose `X-Forwarded-For` entries are trusted (below).          |
| `WEB_ROOT`                     | not set     | Absolute path of the built web app; with it the server serves the web app itself ("Production mode").          |

The optional `ANALYTICS_` variables are described in
[`docs/deployment.md`](../../docs/deployment.md) ("Optional analytics").

### `PUBLIC_ORIGIN`

One origin or several separated by commas (white space around them is ignored), for example
`PUBLIC_ORIGIN=http://localhost:5173,http://192.168.1.20:5173`, so tablets that open the app on the
computer's address work next to the computer itself. Each entry is the address exactly as the
browser shows it (scheme, host, port, no path). The Socket.IO connection of a page that was opened
on any other address is refused (403 `Origin not allowed`).

### `HOST`

- `127.0.0.1`, the default: this computer only.
- `0.0.0.0`: every interface, so other devices can connect.
- An address of the computer: that one only.

At start the log prints a `Server listening at http://<address>:<port>` line for each address it
listens on; with `HOST=0.0.0.0` that is one per interface, so it also shows the computer's
addresses.

Other devices need `HOST=0.0.0.0` in production mode (`pnpm start`). With `pnpm dev` the web app is
on port 5173 and forwards `/api` and `/socket.io` to the server on `127.0.0.1`, so `HOST` can stay
(see [`../web/README.md`](../web/README.md) and "Use it on a local network" in the
[user guide](../../docs/user-guide.md#use-it-on-a-local-network)). Whoever reaches the port can
create trainings: read "Security when you expose it" in
[`SECURITY.md`](../../SECURITY.md#security-when-you-expose-it) first.

### `TRUST_PROXY`

The value is passed to Fastify as `trustProxy`: `false` or unset uses the socket address, `1` means
one proxy (the last entry is the client), `2` two proxies, and so on.

- Behind a reverse proxy set it, otherwise every client shares the proxy's address and therefore one
  rate limit.
- Without a proxy leave it off, otherwise clients can fake their address with the header.

[`docs/deployment.md`](../../docs/deployment.md) shows the server behind a proxy.

## Production mode

`pnpm build:server` (at the repository root) bundles `src/main.ts` with esbuild (module
`src/bundle/build-bundle.ts`) into `dist/server/bin/main.mjs`: one ES module file for Node 24 with
every npm dependency inlined. It also copies the SQL migrations to `dist/migrations/`; the bundle
finds them two folders above itself, where `storage/bundled-migrations.ts` looks relative to its own
file. It also writes `dist/LICENSE`, `dist/THIRD-PARTY-NOTICES.txt` (the licences of the bundled
packages) and `dist/OFL.txt`. `dist/` is ignored by git.

`node dist/server/bin/main.mjs` (or `pnpm start`, which also reads `.env`) then runs with nothing
else installed. The database is the file `OPENRESUS_DB_PATH`; its folder must exist.

### Serving the web app (`WEB_ROOT`)

`WEB_ROOT` is optional: an absolute path to the built web app, a folder with `index.html`; otherwise
the server stops with a configuration error. With it the server serves the web app itself
(`http/static-routes.ts`):

- `GET` and `HEAD` of the files; `Cache-Control: public, max-age=31536000, immutable` under
  `assets/`, `no-cache` for `index.html`;
- a `GET` for a path that matches no file, is not under `/api` or `/socket.io` and accepts
  `text/html` answers `index.html` with status 200 (client routes such as `/d/ABC123`); every other
  unmatched request keeps the JSON 404;
- static files and that fallback are not rate limited; the API limits, the body limit, CORS and the
  Socket.IO origin check do not change.

Set `PUBLIC_ORIGIN` to the origin the browsers open (for example `http://localhost:3000`). The
Content Security Policy of helmet contains `upgrade-insecure-requests` only when every
`PUBLIC_ORIGIN` is `https:`, so `http://openresus.local` and other plain-HTTP origins work.

Without `WEB_ROOT` no static route exists. That is development: `pnpm dev` serves the web app and
proxies `/api` and `/socket.io` here.

## Folder structure

```
src/
  config/     Environment variables -> validated ServerConfig (Zod), ConfigError
  http/       Fastify application: createServer, routes, static files of the web app
              (`WEB_ROOT`), error mapping, logger, rate limits, start-up and graceful shutdown
  domain/     Pure logic (TS-40 applies: no Date.now, no Math.random, no timers;
              use the injected Clock and Rng)
    sessions/ Session rules: code and token generation, SessionService, expiry
              decision and its scheduler (on the injected Clock), the feed of
              sessions the expiry ended
    setup-profiles/ Setup profile rules behind the setup profile routes
    scenarios/ The built-in scenarios as the picker and the preview read them
    uptime.ts  Uptime of `GET /api/health`
  runtime/    Patient model runtime of one session: ticks the patient on the
              injected Clock, applies instructor commands and device actions,
              pacing capture and the pause after a shock
  realtime/   Socket.IO gateway: joins and limits, presence, instructor and
              device commands, broadcasts, the scenario runtime (scenario/),
              session start, end and run records
  security/   Production secure random source (`node:crypto`), used by main.ts only
  storage/    SQLite repositories and migrations (the only place with SQL)
  bundle/     Build of the production bundle (`pnpm build:server`), not part of the server
  cli/        Commands that run beside the server: `pnpm scenario:check` (below)
  bootstrap.ts  Wires configuration, clocks, random sources, storage, expiry
              timer, logger and server
  main.ts       Process entry point (`pnpm dev:server`)
```

The SQL migrations are in `migrations/` next to `src/`. The server is an application, not a library:
the package has no public entry (`exports`), and the end-to-end server
(`e2e/support/e2e-server.ts`) imports `bootstrap.ts` directly.

## Dependency injection

`createServer(deps)` receives
`{ config, clock, wallClock, rng, secureRandom, storage, sessionEnds, logger, catalogue? }`:

- `wallClock` tells the gateway a session's age;
- `sessionEnds` tells it which sessions the expiry job ended (it closes their connections);
- `catalogue` is the rhythm and preset catalogue (the generated one when absent).

Nothing is read from globals, so tests build the application with a `FakeClock`, a seeded `Rng`, a
deterministic `SecureRandom`, an in-memory database (`:memory:`, wall clock from
`createFakeWallClock`) and an in-memory logger and call `app.inject(...)` without opening a port.
Only `main.ts` uses `process`, `systemClock`, `systemWallClock` and `crypto` (`systemSecureRandom`).

`bootstrap` opens the database with
`openStorage({ databasePath: OPENRESUS_DB_PATH, wallClock, logger })`, starts the session expiry
timer and, when the server has stopped (or failed to start), stops the timer and closes the
database.

## HTTP behaviour

| Topic             | Behaviour                                                                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Validation        | Zod schemas from `@openresus/protocol` through `fastify-type-provider-zod`; failures are `invalidPayload` (400).                                                                                    |
| Errors            | One body, `ApiError` (`{ error, message? }`): `invalidPayload` (400), `unauthorized` (401), `notFound` (404), `conflict` and `sessionEnded` (409), `rateLimited` (429), `internal` (500, no stack). |
| Client errors     | Bad JSON (400), body over 64 KiB (413), unsupported content type (415) and any other 4xx keep their status and are `invalidPayload` with fixed messages.                                            |
| Security headers  | `@fastify/helmet` defaults (CSP without `unsafe-inline` scripts; `upgrade-insecure-requests` only when every `PUBLIC_ORIGIN` is https).                                                             |
| CORS              | Only the origins of `PUBLIC_ORIGIN` (one origin or a comma-separated list); the Socket.IO `Origin` check uses the same list.                                                                        |
| Logging           | pino JSON; requests are logged as method, URL and address only; `authorization` and `token` fields are redacted.                                                                                    |
| `GET /api/health` | `{ status: "ok", protocolVersion, uptimeMs }`; uptime comes from the injected clock.                                                                                                                |

## Routes

The limits are per client IP and fixed one-minute windows. "Token" means
`Authorization: Bearer <instructorToken>`; a missing or wrong token and an unknown session both
answer 401 `unauthorized`. Answers that carry or depend on the token have `Cache-Control: no-store`.

| Route                                                | Auth                                                                           | Answer                                                                                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/health`                                    | none, no limit                                                                 | 200 `{ status: "ok", protocolVersion, uptimeMs }`                                                                           |
| `POST /api/sessions`                                 | none, 10 per minute and IP, and `MAX_SESSIONS_PER_IP_PER_HOUR` per hour and IP | 201 `{ sessionId, sessionCode, instructorToken }`; 409 `conflict` when no free code was found                               |
| `GET /api/sessions/:code/public`                     | none, 30 per minute and IP                                                     | 200 `{ allowedDevices, status, lockedDevices }`; 404 `notFound` for an unknown code or the code of an ended session         |
| `GET /api/sessions/:id`                              | token                                                                          | 200 session info (`{ sessionId, sessionCode, status, allowedDevices }`)                                                     |
| `GET /api/sessions/:id/events`                       | token, 120 per minute and IP                                                   | 200 one page of the event log, `{ entries, nextAfterSeq }`; query `afterSeq` (default 0) and `limit` (default 200, max 500) |
| `GET /api/sessions/:id/setup-profiles`               | token, 60 per minute and IP                                                    | 200 `{ profiles }` of the device model in `?deviceId=`: the built-in profiles first, then the custom ones by name           |
| `GET /api/sessions/:id/setup-profiles/:profileId`    | token, 60 per minute and IP                                                    | 200 one profile with its content (`?deviceId=`); 404 `notFound`                                                             |
| `POST /api/sessions/:id/setup-profiles`              | token, 60 per minute and IP                                                    | 201 summary of the new custom profile; 409 `conflict` for a name that exists                                                |
| `PUT /api/sessions/:id/setup-profiles/:profileId`    | token, 60 per minute and IP                                                    | 200 summary of the changed custom profile (`name` and/or `profile`)                                                         |
| `DELETE /api/sessions/:id/setup-profiles/:profileId` | token, 60 per minute and IP                                                    | 204; changing or deleting a built-in profile is 409 `conflict`                                                              |
| `GET /api/scenarios`                                 | token of any session that has not ended, 60 per minute and IP                  | 200 the built-in scenarios as the picker lists them; `?locale=` is a language of `TEXT_LOCALES` (default `en`)              |
| `GET /api/scenarios/:id`                             | token of any session that has not ended, 60 per minute and IP                  | 200 one scenario with every text in the language of `?locale=`, for the preview                                             |
| `GET /api/rhythms`                                   | none, 30 per minute and IP                                                     | 200 the rhythms an instructor can select (without generated ones such as `paced`), in catalogue order                       |
| `GET /api/presets`                                   | none, 30 per minute and IP                                                     | 200 the vital sign presets, in catalogue order                                                                              |

Everything else the control panel and the devices exchange (joining, patient state, commands, device
actions, scenarios at run time) goes over the Socket.IO gateway in `realtime/`; see
[`docs/architecture/protocol.md`](../../docs/architecture/protocol.md).

## Sessions

| Topic        | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Session code | 6 characters of `ABCDEFGHJKMNPQRSTUVWXYZ23456789` via `crypto.randomInt` (`SecureRandom`); up to 10 attempts when the code belongs to a session that is not ended, then 409 `conflict`.                                                                                                                                                                                                                                                                                                              |
| Token        | 32 random bytes, base64url (43 characters). Only the SHA-256 hash (64 lower case hex characters) is stored; compared with `timingSafeEqual`; never logged.                                                                                                                                                                                                                                                                                                                                           |
| Rate limits  | `@fastify/rate-limit` with a store that reads the injected `Clock`; fixed one-minute windows per client IP and route; exceeded: 429 `rateLimited` with `Retry-After`. Requests that fail validation count. Session creation has a second, separate cap per client IP and hour (`MAX_SESSIONS_PER_IP_PER_HOUR`, default 20, SE-11); it counts only requests that passed validation and the per-minute limit. The client IP is the socket address, or the forwarded address when `TRUST_PROXY` is set. |
| Expiry       | Every 10 minutes (injected `Clock`): sessions without activity for more than 12 h end; ended sessions older than `SESSION_RETENTION_DAYS` are purged with their devices and events.                                                                                                                                                                                                                                                                                                                  |
| Layering     | Routes (`http/*-routes.ts`) only translate HTTP; the session rules are in `domain/sessions` (`SessionService`, `computeExpiryCutoffs`, `expireSessions`), the setup profile and scenario rules in `domain/setup-profiles` and `domain/scenarios`.                                                                                                                                                                                                                                                    |
