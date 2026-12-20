---
type: Runbook
title: Reusable data table
description: Table interaction decisions and verification.
timestamp: 2026-12-20T00:00:00Z
plans: [/docs/plans/16_table.md]
tags: [angular, table]
---
# Reusable data table

## 2026-12-20

- **[decision]** Use a native table with Angular CDK, stable keys and consumer-owned row order. Render the entire local dataset without a pager.
- **[verification]** Built the library in production mode and the playground in development mode. All 355 Vitest tests passed. Checked the 100-row playground and the queue page with mock controls in Chromium, including filtering, pinning, resizing, keyboard column ordering, a real pointer drag, narrow scrolling and sort protection. Bruno approved the recorded walkthrough and the rollout to Testing.
- **[verification]** With the navigation feature on main, the library and playground both built again and all 361 unit tests passed. Testing uses the reviewed local UI package.
