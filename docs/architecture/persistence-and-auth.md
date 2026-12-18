# Persistence, sessions and access

How the server stores its data in SQLite, how a session gets its code and instructor token and when
it expires, which links carry them, and the environment variables the server reads.

## Storage

The database is one SQLite file, opened with Node's built-in `node:sqlite` (`DatabaseSync`):
synchronous, no native build step. `OPENRESUS_DB_PATH` sets the path of the file. SQL lives only in
the repository modules of `apps/server/src/storage/`. The file runs in WAL mode with
`synchronous = NORMAL`: a commit does not wait for the disk (only a checkpoint does), so the file
stays consistent and a power loss may lose only the newest commits.

Migrations are numbered plain SQL files in `apps/server/migrations/`. They are applied at startup
inside a transaction, and the applied version is stored in `schema_version`.

| Table             | Content                                                                                                                                                                                                                                                                                                  |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sessions`        | `id` (uuid), `code` (unique while active), `instructor_token_hash`, `status`, `created_at`, `last_activity_at`, `ended_at`, `seed`, `scenario_id`, `allowed_devices` (JSON), `default_setup_profiles` (JSON object device id → profile id), `monitor_model` (unused, see `0004_monitor_model.sql` below) |
| `session_devices` | `session_id`, `device_instance_id`, `device_id`, `setup_profile` (JSON snapshot `{ profileId, profile }`, or NULL), `connected`, `label`, `removed_at`                                                                                                                                                   |
| `event_log`       | `session_id`, `seq`, `session_time_ms`, `source` (`device`/`instructor`/`server`), `type`, `device_instance_id`, `payload` (JSON)                                                                                                                                                                        |
| `setup_profiles`  | custom profiles: `id`, `session_id`, `device_id`, `name`, `base_profile_id`, `profile` (JSON), `created_at`, `updated_at`                                                                                                                                                                                |

Every JSON column is validated with the protocol schemas on write and on read.

### Column details

The migrations:

- `0001_init.sql` creates every table above as a `STRICT` table, so SQLite checks the column types.
  It also creates a `reports` table.
- `0002_session_devices.sql` adds two columns to `session_devices`. Existing rows get `NULL`
  in both.
  - `label`: `TEXT`, `NULL` for none, otherwise 1 to 40 characters, enforced by a `CHECK`.
  - `removed_at`: `TEXT`, `NULL` until the instructor removes the device, then the wall-clock time of
    the removal in the timestamp format below.

  A removed row stays, so the same `(clientId, deviceId)` cannot join again. Removing a row sets
  `connected` to 0, and the list of devices a session shows leaves removed rows out.

- `0003_setup_profiles.sql` adds `base_profile_id`, `created_at` and `updated_at` to
  `setup_profiles` (ISO timestamps as below), a unique index on (`device_id`, lower(`name`)), and
  `sessions.default_setup_profiles` (`NOT NULL DEFAULT '{}'`). Existing session rows get `{}`.
- `0004_monitor_model.sql` adds `sessions.monitor_model`, the device id of the session's
  monitor model, `NOT NULL DEFAULT 'monitor-l15'`. By ADR 0028 the session has
  no monitor model and the column is unused: the server neither reads nor writes it, and a database
  that holds any value in it opens and works. No migration drops it; a later cleanup may.
- `0005_drop_reports.sql` drops the table `reports` with its index
  `reports_session_id_idx`. Nothing ever wrote to it: a recorded 12-lead ECG is the device action
  `twelveLeadAcquired` and a transmitted report is the device action `reportTransmitted`, both in
  the event log. A released migration is never edited, so `0001_init.sql` still creates the table
  and `0005` removes it.
- `0006_session_setup_profiles.sql` adds `session_id` to `setup_profiles`, a reference to
  `sessions(id)` with `ON DELETE CASCADE`, and replaces the unique index by one on (`session_id`,
  `device_id`, lower(`name`)). A custom profile belongs to the session in which it was made. Rows
  from before this migration keep `NULL`: they belong to no session, so nothing lists, reads, applies
  or changes them. A session default that still names such a profile applies nothing.

What has no table and no column:

- Custom scenarios. The scenarios are the built-in YAML files of `scenarios/`. A scenario imported
  from a YAML file (ADR 0032) lives in the run record of its training as the entry
  `scenarioImported` (the normalised definition, the file name, its SHA-256). An import therefore
  belongs to one session, is purged with it and needs no migration. A library of custom scenarios
  is an idea, see [`docs/ideas.md`](../ideas.md).
- The run state. It is rebuilt from the event log (see `protocol.md`, "Run").

Informative columns: three columns are written but never read by the server. They are kept for
inspecting a database and cost nothing.

- `sessions.scenario_id`: the scenario of the session, a built-in or an imported one, for listing.
- `session_devices.connected`: the last known connection of a device row. Presence lives in memory.
- `setup_profiles.created_at`: when a custom profile was made. The list is ordered by name.

| Topic             | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Timestamps        | `created_at`, `last_activity_at` and `ended_at` are ISO 8601 UTC strings with exactly three decimals (`2026-10-11T16:14:00.000Z`), so they sort and compare as text. They come from the injected kernel `WallClock` (`systemWallClock` in production), never from the database.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Keys              | `sessions.id` is the primary key. `session_devices` is keyed by (`session_id`, `device_instance_id`). `event_log` is keyed by (`session_id`, `seq`), and this key is the index of a session's log. `setup_profiles` is keyed by `id`; every query also names the `session_id`.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Cascade           | `session_devices`, `event_log` and `setup_profiles` reference `sessions(id)` with `ON DELETE CASCADE`. `device_instance_id` columns are plain UUIDs without a foreign key.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Session code      | `code` is unique among sessions whose `status` is not `ended` (partial unique index). An ended session keeps its code and gives it back to the pool.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Session columns   | `status` is one of `idle`, `running`, `paused`, `ended`; `paused` is reserved and nothing sets it. `ended_at` is `NULL` until the session ends. `seed` is an unsigned 32-bit integer. `scenario_id` is `NULL` for none, is written when the instructor selects a scenario, built-in or imported, and is cleared by `selectScenario null`. The source of truth for the scenario of a session is the run record (`scenarioSelected` and `selectChecklist`). `allowed_devices` is a JSON array of device ids (`AllowedDevicesSchema`), the models the session accepts; the create request carries it and `SessionInfo` returns it. `default_setup_profiles` is an empty object when no model has a session default. |
| Event log columns | `seq` starts at 1 for each session and grows by 1 without gaps. `source` and `type` are the protocol's `EventSource` and event type. `device_instance_id` is `NULL` when the event concerns no device. `payload` is JSON and is validated together with `type` by `EventLogEntrySchema`.                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Setup profiles    | Custom rows are validated on write and read with `SETUP_PROFILE_SCHEMAS[device_id]` (ADR 0012). The values of a `session_devices.setup_profile` snapshot (`NULL` for none) are checked with the same schema of the instance's model. A later edit of the named custom profile does not change a stored snapshot. Names are unique per session and device model, ignoring case. Built-in profiles are not rows.                                                                                                                                                                                                                                                                                                   |
| `schema_version`  | Created by the migration runner, not by a migration: `version` (primary key), `name`, `applied_at`. The database version is the highest `version`. A database newer than the code is refused at start-up.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Corrupt rows      | A row that fails validation when read is logged (table and failing fields, never content) and raised as `StorageCorruptionError`. It is never returned. An event of a type or shape the protocol no longer has is such a row. The join or history request that reads it is answered `internal` and the server goes on.                                                                                                                                                                                                                                                                                                                                                                                           |

## Sessions

The rules in short; "Session rules" below has the details.

| Rule             | Value                                                                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Session code     | 6 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no 0/O/1/I/L), generated with `crypto.randomInt`                                   |
| Instructor token | 32 random bytes, base64url; only the SHA-256 hash is stored                                                                             |
| Expiry           | Ended automatically after 12 h without activity. An ended session keeps its devices and logs for 30 days (configurable), then is purged |
| Device join      | Session code only. A device can send device actions and receive snapshots; it cannot send instructor commands                           |
| Instructor join  | `sessionId` + token. Several instructor connections are allowed                                                                         |
| Rate limits      | Session creation and code join attempts are limited per IP (Fastify rate limit)                                                         |

### Session rules

| Topic            | Detail                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Randomness       | Codes, tokens and session ids come from an injected `SecureRandom`, so tests are deterministic: `int(maxExclusive)` is `crypto.randomInt`, `bytes(length)` is `crypto.randomBytes`, `uuid()` is `crypto.randomUUID`. The session `seed` comes from the seeded `Rng` and is not a secret.                                                                                                                                                                                                                                                                                                                                                                    |
| Code collisions  | The unique index detects a collision with a session that is not ended (`StorageConflictError`). Creation then retries with a new code, at most 10 attempts, and after that answers `conflict` (409).                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Token storage    | `instructor_token_hash` is the SHA-256 of the token as 64 lower case hexadecimal characters. There is no salt: the token is 256 random bits. The check hashes the offered token and compares the digests with `timingSafeEqual`. A stored value that is not a digest never matches.                                                                                                                                                                                                                                                                                                                                                                         |
| Instructor auth  | `Authorization: Bearer <token>` (scheme case-insensitive). A missing header, another scheme, a wrong token and an unknown session id are all answered with the same `unauthorized` (401) body. An unknown session still hashes and compares, so the answers also take the same time.                                                                                                                                                                                                                                                                                                                                                                        |
| Any-session auth | The scenario routes (`GET /api/scenarios`) are not about one session: they accept the token of any session that is not ended. The offered token is hashed, the sessions with that hash are read (`findActiveByTokenHash`), and the token is compared with the stored hash of each with `timingSafeEqual`. A missing token, a wrong one and one of an ended session are the same `unauthorized` (401).                                                                                                                                                                                                                                                       |
| Public lookup    | Only sessions that are not ended are found by code. An ended session's code is `notFound` (404), like an unknown one. A code is accepted in lower or upper case (`SessionCodeSchema` upper-cases a-z). A code with other characters or the wrong length, or an id that is not a UUID, is `invalidPayload` (400) before any lookup.                                                                                                                                                                                                                                                                                                                          |
| Rate limits      | Fixed one-minute windows per client IP address and per route: creation 10, public lookup 30. Over the limit: `rateLimited` (429) with `Retry-After`. Requests that fail validation count. Session creation also has a separate cap of `MAX_SESSIONS_PER_IP_PER_HOUR` (default 20) per client IP address in a one-hour window (SE-11). The cap counts only requests that passed validation and the per-minute limit. The windows use the injected clock. The client address is the socket address, or the forwarded address (`X-Forwarded-For`) when `TRUST_PROXY` is a number of trusted proxy hops. With `TRUST_PROXY` off, forwarded headers are ignored. |
| Expiry           | Every 10 minutes on the injected clock, first 10 minutes after start-up. A session that is not ended and whose `last_activity_at` is more than 12 h old gets status `ended`. The gateway writes `last_activity_at` at most once a minute per session. An ended session whose `ended_at` is more than `SESSION_RETENTION_DAYS` days old is deleted. A session exactly on a limit is kept.                                                                                                                                                                                                                                                                    |
| Logging          | Requests are logged as method, URL and address. Headers, bodies, tokens and hashes never are (SE-02, SE-08).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

## Links

- Device link / QR: `https://<host>/d/<CODE>` -> device picker -> device host.
- Instructor link: `https://<host>/control/<sessionId>#t=<token>`. The token is in the URL fragment,
  which is never sent in HTTP requests or logs. It is moved to `sessionStorage` immediately and
  removed from the address bar.
- "New training" on the landing page stores the token in `sessionStorage` itself
  (`rememberControlToken`) and opens `/control/<sessionId>/setup` without a fragment. The token
  therefore never stands in the address of a page whose analytics scripts run (AN-07). Where the
  browser blocks the tab storage, the store keeps the token in the memory of the page
  (`browserKeyStore`), so the setup opens the same way and a reload then needs the link again; only
  a store that throws falls back to a full page load of the link with the fragment.

## Configuration

The server validates its environment variables with a Zod schema at startup and fails fast.
`.env.example` documents them; `.env` is gitignored.

- `PORT`, `HOST`, `OPENRESUS_DB_PATH`, `LOG_LEVEL`, `SESSION_RETENTION_DAYS`
- `PUBLIC_ORIGIN`: one origin or several separated by commas
- `MAX_SESSIONS_PER_IP_PER_HOUR`: default 20
- `TRUST_PROXY`: unset or `false`, or a positive number of trusted proxy hops

`PUBLIC_ORIGIN` lists the origins the web app is served from, so that one server works for
`http://localhost:5173` and `http://192.168.1.20:5173` (a tablet that opens the app by the address
of the computer) at the same time.

- Each entry is trimmed of whitespace, must be an http or https URL and is reduced to its origin
  (no path).
- There is at least one entry. An empty entry is an error, and a repeated origin counts once.
- The list is used for CORS and for the origin check of the Socket.IO handshake (`allowRequest`). A
  request without an `Origin` header is let through, any other origin is refused.

Optional web analytics (AN-01,
[ADR 0034](../adr/0034-optional-third-party-analytics.md); `docs/deployment.md` describes the
operation):

| Variable                 | Meaning                                                                                                                                                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ANALYTICS_SCRIPT_URL`   | An `http:` or `https:` address of the tracker script of the operator's Umami instance. With `ANALYTICS_WEBSITE_ID` it switches analytics on. Its origin is the one origin added to `script-src` and `connect-src`, and `Cross-Origin-Resource-Policy` becomes `same-site` (AN-03). |
| `ANALYTICS_WEBSITE_ID`   | The website id (a UUID). Needed together with the script address.                                                                                                                                                                                                                  |
| `ANALYTICS_RECORDER_URL` | Optional. The session recorder script on the origin of the tracker; needs the other two. Replay then runs by default on every page, unless the browser stored a refusal in About.                                                                                                  |

The first two variables are set together or not at all. The server stops with a `ConfigError` that
names the variable when:

- only one of the two is set, or a value is empty;
- the script address is not `http:` or `https:`, or the website id is not a UUID;
- the recorder is on another origin;
- a host has a character that could end a policy directive.

When analytics is on, `ServerConfig.analytics` is
`{ provider: "umami", scriptUrl, websiteId, recorderUrl?, origin }`. The public, never cached route
`GET /api/client-config` answers `{ "analytics": null }` or
`{ "analytics": { "provider": "umami", "scriptUrl", "websiteId", "recorderUrl"? } }`
(`ClientConfigSchema`, strict). The Raspberry Pi environment file and the container image set none
of these variables (AN-12).
