# 0005 SolidJS for all UI

Status: accepted

## Context

The device screens update at high frequency (vitals, LEDs, timers), and the old code used
imperative DOM manipulation. The UI should be declarative without virtual DOM overhead, with one
framework for devices, control panel and landing.

## Decision

Use SolidJS everywhere, with fine-grained signals. Waveforms are drawn on plain Canvas outside the
reactive system (render loop driven by the injected clock).

## Consequences

- `eslint-plugin-solid` rules are mandatory.
- Imperative DOM (`innerHTML`, `document.querySelector` in components) is forbidden.
