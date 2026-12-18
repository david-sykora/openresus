# 0034 Optional web analytics from the operator's own instance, off by default

Status: accepted (2026-12-17)

## Context

The operator of a public instance may want to know how and by whom the platform is used, and to
follow one session from its start with every event in it. OpenResus has no accounts and no
measurement of its own. The server keeps only the trainings and their run records, which say
nothing about visits, browsers, screen sizes or errors in the browser.

A self-hosted web analytics tool answers these questions, but it does not fit every installation:

- The Raspberry Pi appliance is offline by design
  ([ADR 0025](0025-raspberry-pi-appliance-image.md)).
- A school that runs the container on its own network has no analytics server and may not want
  one.
- The instructor link carries the instructor token in its fragment (`/control/<id>#t=<token>`),
  and a tracker or a session recording that saw it would leak control of the training.
- Recording the screen is a stronger intrusion than counting visits. A visitor must be able
  to switch it off.

Two self-hosted tools were compared:

- **Rybbit** (AGPL-3.0): ClickHouse, Postgres, Redis, a backend and a dashboard.
- **Umami** (MIT): one application and Postgres. The session recorder is a separate script, and
  the tracker has a `beforeSend` hook that sees and may rewrite or drop every payload.

## Decision

1. **Umami, optional, by runtime configuration.** Analytics is off unless the operator sets
   `ANALYTICS_SCRIPT_URL` and `ANALYTICS_WEBSITE_ID` for the server. `ANALYTICS_RECORDER_URL` is
   optional and enables session replay. The variables are validated with Zod, and an invalid
   combination stops the server. The server tells the browser through a public
   `GET /api/client-config`. The Raspberry Pi image never sets the variables. The container image
   sets none, so analytics is off until the operator passes them.
2. **Off means nothing happens.** Without the variables the browser downloads no analytics code,
   contacts no other origin, stores nothing and shows nothing. The only trace is one same-origin
   request for the client config. A visitor who switches the recording off stops the recording only:
   the measurement of visits and of the use of the app continues, and the refusal itself is stored in the browser (point 6).
3. **Loaded from the operator's instance, never bundled.** The web app inserts the scripts at
   runtime with the addresses the server gave. No code of the analytics tool is copied into the
   repository or the build.
4. **The Content Security Policy is widened only when analytics is on**, and only by the origin of
   the configured scripts (`script-src`, `connect-src`). With analytics off the policy is
   unchanged. With analytics on, `Cross-Origin-Resource-Policy` is `same-site` instead of
   `same-origin`, so that the replay player of an instance on the same site can load the device
   pictures of a recording.
5. **The instructor token never reaches analytics.**
   - The hook of the tracker script, named by its attribute `data-before-send` (Umami 2.18; the
     `beforeSend` of `window.umamiConfig` is read only from 3.5), removes fragments and queries
     from every address, masks session codes and ids (`/d/:code`, `/control/:id`) and drops a
     payload that still carries a token or a code.
   - The scripts are inserted only after the app has removed the `#t=` fragment from the address.
   - Elements that show the instructor link, the QR code, session codes or user-typed text are
     marked so that a recording blocks or masks them.
6. **Measurement and recording without a consent step, with an opt-out.** Page views and
   the events of point 7 are cookieless and store no IP address. With a recorder
   configured, the recorder runs on every page by default and nobody is asked. The About dialog says
   that the instance measures visits and the use of the app and records the screen, and its switch "Screen recording" turns
   the recording off: the refusal is stored in the browser for 365 days, and with a stored refusal
   nothing of the recorder is requested after a reload. The free text of the forms is masked in the
   recording and the PIN field is blocked; the operator should set the replay mask level `strict`;
   without the replay settings of `docs/deployment.md` shown texts, codes and QR codes are visible in
   a recording.
   Anything a jurisdiction requires beyond this is the operator's decision.
7. **Events are generic.** Every instructor command and every device action the app sends to the
   server is also sent as an analytics event named by its protocol type, with properties taken
   from an allowlist of non-identifying fields. A test over the protocol schemas fails when a new
   field is neither allowed nor excluded. Each event carries `role` and a pseudonymous
   `trainingRef` derived from the session id, which links the instructor and the devices of one
   training and cannot be used to join it. The id of a custom setup profile is sent as `custom`.

## Consequences

- An installation without the variables behaves exactly as before. The visual baselines and the
  tests run with analytics off.
- The operator of an instance with analytics runs and secures the analytics stack, and is the
  controller of the data it collects. `docs/deployment.md` describes what to configure: the
  default login, telemetry, the replay settings and the maximum recording length.
- A new instructor command or device action needs one decision in the analytics allowlist. The
  schema test makes it explicit.
- Session recordings of the device pages show no waveforms, because they are drawn on canvases.
- The analytics tool's scripts and API can change. OpenResus depends only on loading the scripts
  by address, on the `data-before-send` attribute of the tracker script (and
  `window.umamiConfig`), and on `umami.track`, all behind one module of the web app. The generic
  variable names allow another tool later.
