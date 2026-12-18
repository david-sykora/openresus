# 0002 Neutral device and feature naming

Status: accepted

## Context

The simulator models real device classes. Using manufacturer names, product
names or trademarked feature names in code, commits, docs or assets could cause
legal problems for an open-source project.

## Decision

- Devices get neutral names: `MonitorL15` (`monitor-l15`), `MonitorC3`
  (`monitor-c3`); future devices follow the pattern `<Kind><Code>`.
- Trademarked feature names are replaced by generic terms (for example the
  resuscitation event report is the "Event Summary"; the rhythm analysis
  system is "shock advisory analysis").
- The specifications state behaviour only.
- A brand guard (denylist kept outside the repository: CI secret + local
  untracked `.brandguard`) scans files, commit messages and asset metadata in
  pre-commit and CI.

## Consequences

- Contributors must use the glossary in `docs/standards/naming-and-legal.md`.
- Screen messages use generic terms in place of trademarks.
