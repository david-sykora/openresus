# 0015 Device reports as descriptors, drawn in the browser

Status: superseded by 0018

## Context

The MonitorL15 prints a strip of channel 1 on PRINT (L15-REP-001), a shock report after a shock
with auto print on (L15-REP-003) and the 12-lead report (L15-L12-004, L15-L12-007). The
strip and the shock report are ideas for later. The 12-lead report is the first
printout the simulator builds, and the design must take the others later without a new decision.

L15-REP-002 says that printouts are "SVG/PDF generated server-side from the waveform engine". That
conflicts with three things that hold today:

- The dependency rules (`docs/architecture/overview.md`): `apps/server` depends on `protocol`,
  `physiology` and `timeline` only. It never imports `waveforms`, and a PDF library would be a new
  server dependency for one feature.
- Printing happens in the browser; there is no server-side PDF.
- OQ-193: the statechart emits a local `startReport`, but the protocol has no device action that
  creates a report, and the `reports` table stores untyped JSON that nothing writes.

The device already knows everything a printout shows: which rhythm descriptors (with their seeds)
and overlays its channel 1 drew in a time window, the lead, its measured heart rate, the age and
sex it asked for, the setup profile's format and mode. The waveform engine is a closed form of
session time, so the same descriptors give the same samples anywhere.

The design starts from three choices:

- the device sends a report descriptor, the server validates and stores it, and the browser draws
  it with `@openresus/waveforms`;
- the printout tray lives only on the device page;
- the 12-lead report is also shown in the control panel as a structured view (no paper replica).

## Decision

- A printout is a **report descriptor**: strict Zod schemas in `@openresus/protocol` (`report.ts`),
  one per kind, discriminated by `kind`. Only `twelveLead` is defined; later kinds (strip, shock
  report) are added as new members. A descriptor carries:
  - ids: `reportId` as a UUID made by the device from its injected `Rng`, and the record id;
  - times on the session clock;
  - the measurements the device owns (heart rate, age, sex, PR, QRS, per-lead STJ);
  - the setup values that shape it (format, ECG mode, interpretation on or off, printed or only
    stored);
  - the **signal source**: the list of time segments with the rhythm descriptor, the previous
    rhythm, the ST value and the ECG overlays that the device's channel sampler used.

  It never carries samples, SVG or PDF.

- The device sends it with a new reliable device action `reportCreated { descriptor, at }`. The
  server validates it, refuses a duplicate `reportId` idempotently (a retried reliable action gets
  the same answer), stores it in `reports` with the session, the active run and the device
  instance, adds the 12-lead interpretation from the rhythm catalogue (statements, QT/QTc, axes;
  L15-L12-008) and emits `report:created`. The event log gets a short entry
  `reportCreated { reportId, kind }`; the descriptor itself lives only in `reports`.
- The browser draws reports. `apps/web` gains a direct dependency on `@openresus/waveforms` (a new
  arrow in the dependency rules). A shared renderer in `apps/web/src/reports/` turns a stored
  report into a structured view with strips drawn as SVG from the same sampling functions the
  devices use. Printing uses a print container of the browser.
- The printout tray is a device-page component (`apps/web/src/device-host/`) that lists the printed
  reports of that device in the current run (only printed 12-lead reports at first). The control
  panel shows only the 12-lead reports, as a structured view; it has no tray.
- L15-REP-002 is amended accordingly; OQ-193 is adopted with this design.

## Consequences

- No new server dependency and no server-side rendering. The server stays free of `waveforms`, and
  stored reports stay small (parameters and seeds, never samples).
- A report is drawn again each time it is opened, so a later change of the waveform engine changes
  how an old report looks. The golden checks of `@openresus/waveforms` keep such changes
  deliberate, and the stored descriptor records the protocol version it was written with.
- The 12-lead interpretation comes from the server's catalogue, so a device needs no clinical
  content. The device computes only what depends on its own state (heart rate, the STJ of its
  signal source, the prompts' age and sex).
- Report kinds that only the backlog can trigger (Event Summary, Trend Summary, Vital Signs,
  snapshot, continuous) get no descriptor until they are planned. The existing kind names stay in
  `ReportKindSchema` for compatibility.
- `docs/architecture/overview.md` gets the `apps/web -> waveforms` arrow, and the
  dependency-cruiser configuration allows it. `docs/architecture/protocol.md` and
  `persistence-and-auth.md` describe the schemas, the action, the routes and the `run_id` column.

## Notes

**Note (1.0).** This decision was superseded by ADR 0018 before it was implemented: no
report descriptor, no `reportCreated` device action and no printout tray were built, and nothing
ever wrote a report. The unused parts are deleted (protocol version 22): the `reports` table (server
migration `0005_drop_reports.sql`), `SqliteReportRepository`, `Storage.reports`, the event
`report:created` with its `ReportCreatedSchema`, and the report routes. `ReportIdSchema` and
`ReportKindSchema` stay, for the id of a 12-lead record and for `reportTransmitted`.
