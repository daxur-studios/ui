---
type: Plan
title: Reusable sidebar and toolbar
description: Nested navigation, space-aware actions and optional coordination through Portal Layout.
timestamp: 2026-12-19T23:16:00Z
status: in-progress
runbook: /docs/runbook/15_app-navigation.md
---

# Reusable sidebar and toolbar

**TL;DR** Give an app a sidebar, a toolbar or both. Each works in an existing layout. An optional shell coordinates the workspace and lets controls move between surfaces. Keep the current page obvious and every action reachable as the available space changes.

The first build from UI main is ready for review at `/navigation`. See the [consumer guide](../../projects/ui/README.md#app-navigation) and [verification log](../runbook/15_app-navigation.md). Unchecked items below describe the wider acceptance target.

## The first experience to prove

Open a deep link to **Projects → Aurora → Releases** on a laptop. The sidebar shows the active path. The toolbar has a wide search field, Filter, Export and a primary Create action. Type a query and narrow the workspace by opening a second pane.

1. Export moves under **More**. The search keeps the query and caret. Create stays visible while it fits.
2. The sidebar reduces to a rail with Projects marked. Opening it reveals Aurora and Releases at the previous scroll position.
3. At phone width, open navigation over the workspace. Go one level deeper, go back one level, then select a page. The drawer closes after successful navigation. A cancelled route change leaves it open.
4. Widen the workspace. The desktop layout returns with the user's preferred side and width. No duplicate actions, lost drafts or empty strips.

## How an app adopts it

| Owner | Responsibilities |
| --- | --- |
| Portal Layout | Named destinations, ordered contributions, occupied space and moving mounted controls. Use existing primitives wherever they fit. |
| UI | Sidebar, navigation list, toolbar, overflow, focus, theme and responsive defaults. Offer a small optional shell for coordinated resizing, overlay order and moving controls. |
| App | Routes, active destination, allowed actions, content, branding and whether to save preferences per user and workspace. |

Use ordinary projected content for local composition. For a page contributing actions elsewhere, use Portal Layout targets and ordered outlets scoped to the shell instance. Remove contributions with the page. Nesting two shells must never mix their tools.

For a live control moving between toolbar and sidebar, use a content-sized flow widget with one destination at a time. A floating launcher can use a persistent widget with a fixed fallback trigger if no free space exists. Keep modal focus and restoration in UI. Prefer a separate UI integration entry point so an app importing only a button need not configure a shell or install Portal Layout. Prove that with a packaged consumer.

## Visual direction

Make the workspace the focal point. Use a quiet surface, a fine divider and consistent icon, label and trailing columns. Keep one accent for the current destination. Give its parent a subtle indicator and reserve badges for useful counts. In a rail, show the label on focus and hover. On touch, tapping a group opens a labeled list. Keep placement controls in a customization menu.

Compare a compact dark editor with a spacious light project dashboard using the same components. Let the app replace the brand, imagery, typography and templates without copying the interaction logic. Judge both with real long labels, a missing image and a selected item several levels deep.

## Sidebar

- **Placement and slots.** Left or right, with logical start and end for mirrored layouts. Keep identity or workspace switching at the top, a scrolling middle and account or settings at the bottom. Let apps fill all three. If the pinned areas alone exceed the available height, allow the whole panel to scroll so every control stays reachable.
- **Navigation.** Support real links, commands, expandable groups and separators with stable IDs. A parent that is also a destination gets separate link and disclosure controls. Use an image, icon, initials or custom template beside a required accessible name. Allow badges and secondary text. Represent selection with shape or weight as well as color.
- **Depth.** Open ancestors on deep links and browser Back or Forward. Mark the current link and its ancestors. Expand inline while labels fit. Switch to a titled subpage with Back and a visible path when indentation would squeeze labels. Restore focus and scroll per level. Independent nested panels can hold arbitrary content with their own heading and close action.
- **Space.** Default to pushing content on wide layouts, an icon rail at intermediate widths and a closed overlay drawer on small layouts. Respect a minimum usable workspace width even with two sidebars. Let apps choose push or overlay, rail or fully hidden, and optionally resizable width with keyboard adjustment and reset. A hidden panel always has an external opener.
- **Overflow.** Scroll by default. Offer More for short action lists. Keep a visible indication of the active branch if it moves under More.

## Toolbar and overflow

Top or bottom, with leading, flexible and trailing slots. Size to content. Default to one row and a labeled More button. Allow wrap or scrolling by choice. A collapsed bar can keep essential actions, leave a floating launcher or send tools to a named sidebar slot. If the destination disappears or closes, keep a reachable fallback. Never put the only reopen button inside the closed surface.

1. Measure the available container and actual item sizes including gaps. Support mixed icons, text, split buttons, custom HTML and groups that must stay together. Allow an explicit size hint for late content.
2. Try the full set first. When it overflows, reserve More and move low-priority groups first, breaking ties from the end. Preserve source order in both places. Allow compact variants before moving an item. When even pinned items cannot fit, offer the full set through a single accessible launcher.
3. Simple actions can use a menu representation. Put interactive forms in a labeled popover or sheet with normal tab order. Keep one live instance of each field. Keep the focused control in place while feasible. If it must move, retain its value and focus or focus the visible trigger that reveals it.
4. Start with a stable reserved row and reachable fallback. Batch measurements and apply one placement change before paint. Recalculate on container, content, image, font, locale or density changes. Avoid measuring already-shrunk items as their natural size. Verify that showing More cannot repeatedly trigger its own removal.

## Details that make this reusable

- **Keyboard and touch.** Use a labeled navigation landmark, native links, disclosure buttons with expanded state and visible focus. Tab through navigation, use arrows within a composite toolbar, and let Escape dismiss only the innermost open layer. A modal drawer contains focus, prevents background interaction and returns focus to its opener on dismissal. On navigation, let the app focus the destination heading.
- **Responsive state.** Use container space so a narrow pane on a laptop behaves sensibly. Keep temporary responsive changes separate from saved choices. Clamp restored widths, discard missing item IDs and allow reset. Account for device safe areas, the on-screen keyboard, zoom and landscape phones.
- **Theme.** Inherit [UI theme and density](06_theming-and-density.md). Map sidebar and toolbar variables to the existing [tokens](../../projects/ui/src/lib/styles/_tokens.scss) for typography, surfaces, spacing, focus, motion and states. Carry the instance's theme into detached overlays. Support reduced motion, forced colors and long translated labels. Reserve image dimensions and show a fallback for broken images.

## Delivery and acceptance

- [x] **First review.** Demonstrate the journey above in one realistic app with three navigation levels, pinned regions, one wide live field and mixed actions. Show a second theme and the same toolbar embedded independently.
- [ ] **Placement options.** Exercise both sides, both toolbar edges, inline and overlay modes, resize, compact and floating controls, moving a live control to the sidebar, two simultaneous panels and removal of a destination.
- [ ] **Tests.** Unit-test fitting at exact boundaries, group priority and impossible fits. In Playwright cover 320 and 390 px phones, landscape, laptop, narrow embedded regions, keyboard, touch, RTL, zoom and late content. Verify active routes, preserved values, caret, scroll, actual focus, reachable controls and no unintended page scroll. Check every action appears exactly once across visible controls and open overflow.
- [ ] **Visual stability.** Sample consecutive frames on load and across each threshold in both directions. Check for flashes, clipping, overlap, missing triggers and repeated swaps. Include slow fonts, an image failure and a changed badge width. Fail the reservation check if its inspector is missing. Verify key bounds directly too.
- [x] **Review evidence.** Record a short narrated Stop Motion UI walkthrough of nested sidebar navigation and toolbar overflow using the tested build. Include the phone transition and return to desktop. Review before landing.

Defer drag-to-reorder, favorites, history and a command palette until the everyday journey works. Keep stable IDs and app-owned actions so these additions can share the same destinations later.
