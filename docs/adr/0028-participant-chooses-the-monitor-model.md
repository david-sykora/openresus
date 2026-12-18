# 0028 The participant chooses the monitor model; connected monitors restrict the scenarios

Status: accepted (2026-12-08)

Supersedes: decision 4 of ADR 0023, and for the device picker route `/d/<code>` only: point 2 of
ADR 0021 and point 2 of ADR 0020 (every device route is dark). The device pages
`/d/<code>/<deviceId>` and `/dev/layout/**` stay dark.

## Context

A session has had one monitor model, `session:state.monitorModel` (stored in
`sessions.monitor_model`, migration `0004_monitor_model`, default MonitorL15). The instructor
chooses it on the setup page with `setMonitorModel`. The server refuses a change while a monitor
is connected (`monitorConnected`) and a change to a model that cannot run the chosen scenario
(`scenarioNeedsMonitor`); every change is logged as `monitorModelChanged`. The model decides:

- which scenarios the setup offers and the server accepts (ADR 0023 decision 4,
  `unsupportedMonitor`);
- the order and the "Chosen" mark of the device picker `/d/<code>`;
- the QR target of the setup (`/d/<code>/<model>`);
- the automatic ALS profile default;
- the capabilities the control panel uses (NT-01);
- the fallback of the controlled device in the view "Device".

The setup page removes the model choice from the instructor: the code, the QR code
and the link lead to the training, and each participant chooses the model on their own device. A
model that nobody chose but that the session still carries is a hidden rule that misleads: a
MonitorD3 that joins a session whose model is still MonitorL15 runs scenarios the session model
allows but the D3 cannot finish, and a session with only a MonitorB8 shows therapy controls.

So the session model goes away, the connected monitors decide instead, and the participant's picker
becomes an app page in the viewer's theme.

## Decision

1. **No session model.** `monitorModel` leaves `SessionState` and `SessionPublicInfo`, the command
   `setMonitorModel` leaves `InstructorCommand`, and `DEFAULT_MONITOR_MODEL` stops being a session
   fallback. This is a breaking schema change (`PROTOCOL_VERSION` 26). The entry type
   `monitorModelChanged` is gone as well (`PROTOCOL_VERSION` 30): nothing writes it. The participant's choice
   writes no new entry: the join of the device is already part of the session state.
2. **Availability by connected monitors.** A scenario is available when at least one connected,
   not removed monitor of the session can send every device action it needs (`unsupportedActions`
   over a set of models). With no monitor connected every scenario is available. A removed or
   disconnected monitor does not restrict. The server's selection check and the setup's picker use
   the same rule; the refusal stays `unsupportedMonitor`.
3. **Late joins.** While a scenario is chosen, a monitor whose model cannot run it is refused at
   `session:join` with `scenarioNeedsMonitor` (the code is reused with this meaning), and the
   picker shows that model disabled with the reason in words. The scenario stays chosen.
4. **Profiles.** The setup's profile choice sets the session default for every monitor model
   (`setDefaultSetupProfile` once per model); "ALS training" is the automatic default of every
   model when a training is created. The model-specific profiles are offered once a monitor of
   that model is connected; a change after a monitor joined applies at its next power-on, as
   before.
5. **Picker theme.** The picker `/d/<code>` is an app page in the viewer's theme with the shared
   header (language, theme); the device pages stay dark (ADR 0021 point 2 otherwise unchanged).

## Consequences

- The setup has no model cards and no hint to disconnect a monitor first; the QR code and
  the link of the setup point to `/d/<code>`. The add-monitor sheet of the control panel still
  opens `/d/<code>/<model>` for the model the instructor picks there.
- The control panel's session capabilities are the union of the models of the session's devices;
  with no device every capability counts, so nothing disappears before a monitor joins. The
  controlled device falls back to the first connected monitor, else to the first device of the
  session even when it is disconnected, else to none (MP-12).
- The requirements on the model choice of the setup are superseded;
  `docs/architecture/ui-rendering.md` and `protocol.md` describe the new rules.
- `sessions.monitor_model` is no longer read or written; the column stays in the database (no
  destructive migration) and may be dropped by a later cleanup.
- About 20 e2e fixtures that chose a model with `setMonitorModel` join the wanted model instead.
- ADR 0023 keeps decisions 1, 2, 3 and 5; its decision 3 reads "the models of the joined devices"
  instead of "the session's model and the joined devices".
