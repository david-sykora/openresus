# 0008 XState statecharts for device logic

Status: accepted

## Context

In the old version, modes (manual, AED), dialogs and timers were managed by
ad-hoc flags and classes, which led to deadlocks (electrode check), races
(charging) and wrong transitions (disarm leaving AED mode).

## Decision

Device logic is an XState v5 statechart with parallel regions (power, therapy,
pacer, metronome, NIBP, alarms, UI navigation, acquisition). Clock and RNG are
injected. The view is a pure function of the machine snapshot.

## Consequences

- Behaviour is testable without rendering, with a fake clock.
- The statechart structure is documented per device
  (`docs/devices/<id>/13-statechart.md`) and reviewed against the spec.
