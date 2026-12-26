---
type: Runbook
title: Angular 22 pilot
description: Local upgrade evidence and remaining consumer checks.
timestamp: 2026-12-26T00:00:00Z
plans: [/docs/plans/18_angular-22.md]
tags: [angular, testing]
---

# Angular 22 pilot

## 2026-12-26

- Started from main a866ec0. Left feat/dock-panel untouched. Node 22.23.2, Angular 20.3.34, then 21.2.28 at 659ad0f and 22.3.4 at 07aa52e. Vitest 3.2.7 on 20 and 4.1.12 on 21 and 22.
- For 21 and 22, use the local Portal Layout 0.1.0 partial build from c2838ff with Angular 21 and 22 peer alternatives. Repack with npm pack as in [local packages](../local-packages.md). Verify SHA256 cf02b16bee93be1f6f1afdb6c6e7fc44cfcba5f375019b25d32611c32a7c43fa. The lockfile requires these exact bytes. Stop Motion UI stayed at 0.6.0.
- For each major, npm test (364), npm run test:dom (80), npm run build:ui and ng build demo passed. The newer test builder needs node types for fixtures. Set rootDir to .. in demo configs to include the sibling library. Library type checks passed with --noEmit --sourceMap on the workspace compiler and standalone 7.1.2. App and spec checks also passed on 21 and 22. CSS budget warnings remain.
- Keep the generated Eager and safe navigation changes on 22. Dropped generated diagnostic suppressions. Playwright, real consumer checks and rollout branch selection remain open. Published peer declarations are unchanged.
