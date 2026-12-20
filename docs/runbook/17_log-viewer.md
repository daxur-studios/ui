---
type: Runbook
title: Reusable log viewer
description: Log presentation, interaction and consumer verification.
timestamp: 2026-12-20T00:00:00Z
plans: [/docs/plans/17_log-viewer.md]
tags: [angular, logs]
---
# Reusable log viewer

## 2026-12-20

- **[decision]** Keep transport, history and editor policy in the consumer. Give the library plain text and emit file references. Keep copying faithful to the supplied text.
- **[action]** Exported UiLogViewer with per-source follow and search state, local theme tokens, file activation policy and a plain-text copy action. See the [consumer guide](../../projects/ui/README.md#log-viewer).
- **[finding]** The production package and all 364 library tests passed. The gateway rehearsal covered next and previous matches, a fresh stream chunk during archive review, wrap, pause, follow and the 390 px layout. VS Code handoff and operating system clipboard permissions were outside the rehearsal.
