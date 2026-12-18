# Architecture overview

OpenResus is a training simulator. An instructor runs a **session**; trainees use one or more
simulated **devices** on other screens. The server owns the simulated patient; devices own their
own device state.

Five monitors exist:

| Device                           | Kind                                                              |
| -------------------------------- | ----------------------------------------------------------------- |
| MonitorL15, MonitorC3, MonitorD3 | monitor/defibrillators                                            |
| MonitorG1                        | an own generic monitor/defibrillator without front art (ADR 0029) |
| MonitorB8                        | bedside patient monitor, no therapy                               |

The participant chooses the model on the device (`/d/<code>`). The session has no monitor model of
its own (ADR 0028); the server and the control panel read the models from the device registry.

## Repository layout

```
apps/
  server/            Fastify + Socket.IO + SQLite; sessions, patient model runtime, scenario runtime
  web/               SolidJS app: landing, control panel, device host
packages/
  kernel/            Zero-dependency primitives: Clock, FakeClock, system clock, Rng, seeded RNG
  protocol/          Zod schemas + inferred types for every message and REST payload
  physiology/        Patient model: rhythm catalogue, vitals, trends, action effects (pure)
  waveforms/         Seeded waveform generators and beat schedules (pure)
  timeline/          Run record: event catalogue, evaluation checklist, fold of the event log (pure)
  scenario-engine/   Scenario schema and validator, compilation to a checklist, the pure engine
                     (step, replay, progress) and the built-in scenarios (pure)
  device-sdk/        DeviceDefinition contract, FixedStage, canvas sweep renderer,
                     audio service, clock/rng interfaces, menu framework
  i18n/              Typed message catalogues and the translation function
devices/
  _template/         A minimal working device to copy when adding one (not registered in the app)
  monitor-l15/       The MonitorL15 device plugin, a monitor/defibrillator
  monitor-c3/        The MonitorC3 device plugin, a monitor/defibrillator
  monitor-b8/        The MonitorB8 device plugin, a bedside patient monitor with an alarm system
  monitor-d3/        The MonitorD3 device plugin, a compact monitor/defibrillator with an alarm system
  monitor-g1/        The MonitorG1 device plugin, an own generic monitor/defibrillator without front art, with
                     a landscape and a portrait stage (no layout.config.json)
scenarios/           Built-in scenarios (YAML), validated by the scenario schema in the build
tools/               Repository tools: code generators, repository checks, verify runner and gate,
                     figure and picture renderers (one package each, see tools/README.md)
e2e/                 Playwright journeys and screenshot tests (whole system)
docker/              Dockerfile, build script and tests of the container image (docker/README.md)
rpi/                 Builder, tests and documents of the Raspberry Pi appliance image (rpi/README.md)
docs/                This documentation
```

Every device except the template is a workspace package that implements the `DeviceDefinition`
contract of `device-sdk` and is registered in the app. The devices do not share one internal
layout: each is organised by what it models (see `docs/devices/<id>/README.md` and `device-sdk.md`).

Package names use the scope `@openresus/` (for example `@openresus/protocol`). Devices are named
`@openresus/device-<id>`.

Each tool in `tools/` is a workspace package with its own `tsconfig.json` and `vitest.config.ts`,
like the apps and packages. The root Vitest configuration runs every package as a project with its
own coverage threshold, and `pnpm typecheck` checks every package with its own settings (Node types
for the tools), so a tool's dependencies and tests never leak into the app code
([`tools/README.md`](../../tools/README.md)).

## Generated files

Eleven tracked files end in `.generated.ts`. Do not edit them; run the generator and commit its
output with the source.

| Files                                                                                                          | Count | Generator         |
| -------------------------------------------------------------------------------------------------------------- | ----- | ----------------- |
| `devices/*/src/layout.generated.ts`: the four devices that have a layout configuration and the device template | 5     | `pnpm layout:gen` |
| the catalogue modules of `packages/i18n/src/`                                                                  | 3     | `pnpm i18n:gen`   |
| the rhythm and preset catalogues of `packages/physiology/src/catalogue/`                                       | 2     | `pnpm data:gen`   |
| the built-in scenarios of `packages/scenario-engine/src/builtin/`                                              | 1     | `pnpm data:gen`   |

They are committed because the packages import them and no install, build or test step runs a
generator, so a fresh checkout typechecks, tests and builds as it is. `pnpm verify` runs the
matching `*:check` scripts, which fail when a committed file is stale. Prettier and the coverage
measurement skip the generated files.

## Dependency rules

```mermaid
flowchart LR
  protocol
  i18n
  physiology --> protocol
  waveforms --> protocol
  timeline --> protocol
  scenarioEngine[scenario-engine] --> protocol
  scenarioEngine --> timeline
  deviceSdk[device-sdk] --> protocol
  deviceSdk --> i18n
  deviceSdk --> waveforms
  l15[devices/monitor-l15] --> deviceSdk
  l15 --> waveforms
  l15 --> protocol
  l15 --> i18n
  c3[devices/monitor-c3] --> deviceSdk
  c3 --> waveforms
  c3 --> protocol
  c3 --> i18n
  b8[devices/monitor-b8] --> deviceSdk
  b8 --> waveforms
  b8 --> protocol
  b8 --> i18n
  d3[devices/monitor-d3] --> deviceSdk
  d3 --> waveforms
  d3 --> protocol
  d3 --> i18n
  g1[devices/monitor-g1] --> deviceSdk
  g1 --> waveforms
  g1 --> protocol
  g1 --> i18n
  server[apps/server] --> protocol
  server --> physiology
  server --> timeline
  server --> scenarioEngine
  web[apps/web] --> protocol
  web --> deviceSdk
  web --> i18n
  web --> timeline
  web --> scenarioEngine
  web -->|"via device registry only"| l15
  web -->|"via device registry only"| c3
  web -->|"via device registry only"| b8
  web -->|"via device registry only"| d3
  web -->|"via device registry only"| g1
```

Every package, device and app may also depend on `kernel`, which the diagram omits.

| Rule                                                                                                                                                    | Enforcement                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `kernel` depends on nothing (internal or external).                                                                                                     | dependency-cruiser                                                                |
| `protocol` and `i18n` depend on nothing internal except `kernel`.                                                                                       | dependency-cruiser                                                                |
| `physiology` and `waveforms` are pure: no DOM, no Node APIs, no I/O, no `Date.now`, no `Math.random`.                                                   | dependency-cruiser + ESLint `no-restricted-globals` / `no-restricted-properties`  |
| `timeline` depends only on `kernel` and `protocol`; `scenario-engine` only on `kernel`, `protocol` and `timeline`, and both are pure like `physiology`. | dependency-cruiser (`timeline-stays-pure`, `scenario-engine-stays-pure`) + ESLint |
| Devices never import `apps/*`, `physiology` or other devices.                                                                                           | dependency-cruiser                                                                |
| `apps/web` imports devices only through `apps/web/src/devices/registry.ts`.                                                                             | dependency-cruiser                                                                |
| `apps/server` never imports `device-sdk`, devices or Solid.                                                                                             | dependency-cruiser                                                                |
| No package imports from another package's `src/` internals; only from its public entry (`index.ts`).                                                    | dependency-cruiser                                                                |

Package subpath entries are `src/<name>/index.ts` and are listed in the package's `exports`.

## Runtime data flow

```mermaid
sequenceDiagram
  participant I as Control panel (instructor)
  participant S as Server
  participant D as Device (MonitorL15, MonitorC3, MonitorB8, MonitorD3 or MonitorG1)
  I->>S: instructor:command (set rhythm, attach pads, select scenario)
  S->>S: patient model + scenario runtime update
  S-->>D: patient:snapshot (seq, sessionTime, rhythm, vitals, attachments, flags)
  S-->>I: patient:snapshot, session:state
  D->>D: statechart + local waveform generation
  D->>S: device:action (defibrillate, pacingChanged, nibpMeasured...)
  S->>S: apply the action to the patient, record it, step the scenario or apply the armed shock outcome
  S-->>D: patient:snapshot (new rhythm after shock)
  D->>S: device:status (power, mode, energy, shock count, pacer, NIBP)
  S-->>I: device:status (mirror for the instructor)
```

Key properties:

- **One time base.** The server defines `sessionTimeMs`. Clients estimate the offset with
  `time:sync` pings and convert. All waveform generation is a function of session time, so several
  devices show the same beat at the same moment.
- **Snapshots, not patches.** The server sends full patient snapshots with a monotonically
  increasing `seq`. Clients drop anything older than what they have. Snapshots are small (no
  samples), sent on change and at least every 2 s.
- **Waveforms are generated on the device** from the snapshot (rhythm descriptor + parameters +
  seed). The server never streams samples.
- **Device-local physiology coupling.** Pacing pulses, sync shock timing and the shock artefact
  must line up with device-local timing. The device computes them locally from parameters the
  server provides (for example `captureThresholdMa`) and reports actions; the server updates the
  patient model accordingly (for example perfusion when paced). See `physiology.md`.

## Production runtime

In development two processes run: `pnpm dev:server` (the server through `tsx`) and `pnpm dev`
(Vite, which proxies `/api` and `/socket.io` to the server). The production runtime is one process.
The container image and the Raspberry Pi image
([ADR 0025](../adr/0025-raspberry-pi-appliance-image.md)) run this production build.

- **Build.** `pnpm build` builds the web app into `apps/web/dist`. `pnpm build:server` bundles the
  server with esbuild into one ES module file for Node 24 (`dist/server/bin/main.mjs`) with the SQL
  migrations beside it (`dist/migrations/`). Every npm dependency is inlined and only `node:*`
  built-ins stay external, so `node dist/server/bin/main.mjs` (or `pnpm start`) runs with no
  `node_modules`. Both builds also write the licence texts of what they contain: `dist/LICENSE`,
  `dist/THIRD-PARTY-NOTICES.txt` and `dist/OFL.txt`, and `LICENSE.txt` and
  `THIRD-PARTY-NOTICES.txt` in the web build. A build fails when a bundled package has no licence
  text.
- **Pages.** With the optional variable `WEB_ROOT` (an absolute path to the built web app) the
  server also serves the pages with `@fastify/static`. Files under `assets/` are cached for a year
  and `index.html` is revalidated. A `GET` that matches no file, is not under `/api` or `/socket.io`
  and accepts `text/html` gets `index.html` (history routing); everything else unknown keeps the
  JSON 404. Static files are not rate limited. Without `WEB_ROOT` the server behaves as in
  development.
- **Security headers.** One process and one origin serve the pages, `/api` and Socket.IO, so the
  security headers stay in helmet. Its Content Security Policy keeps `upgrade-insecure-requests`
  only when every `PUBLIC_ORIGIN` is `https:`, so plain-HTTP origins such as
  `http://openresus.local` work.
- **Analytics.** With the optional variables `ANALYTICS_SCRIPT_URL` and `ANALYTICS_WEBSITE_ID` (and
  `ANALYTICS_RECORDER_URL`) the server also tells the browser, through `GET /api/client-config`, to
  load the tracker of the operator's own Umami instance, and its Content Security Policy gains that
  one origin. Without them nothing of analytics exists
  ([ADR 0034](../adr/0034-optional-third-party-analytics.md), `docs/deployment.md`).

## Where to read next

| Topic                     | Document                                             |
| ------------------------- | ---------------------------------------------------- |
| Device plugin contract    | [`device-sdk.md`](device-sdk.md)                     |
| Messages and REST API     | [`protocol.md`](protocol.md)                         |
| Patient model             | [`physiology.md`](physiology.md)                     |
| Waveforms                 | [`waveforms.md`](waveforms.md)                       |
| 12-lead ECG and ACS       | [`twelve-lead.md`](twelve-lead.md)                   |
| Run record and checklist  | [`timeline.md`](timeline.md)                         |
| Scenarios                 | [`scenarios.md`](scenarios.md)                       |
| Storage, sessions, access | [`persistence-and-auth.md`](persistence-and-auth.md) |
| Fixed stage, scaling, CSS | [`ui-rendering.md`](ui-rendering.md)                 |
| Translations              | [`i18n.md`](i18n.md)                                 |
| Decisions                 | [`../adr/`](../adr/)                                 |
