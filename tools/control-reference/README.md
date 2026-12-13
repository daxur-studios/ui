# Flight control references

Use the light or dark sheet as an **exclusion reference** alongside a positive art reference. The image tool can still imitate its inputs. Inspect the result with the colour and texture mentally removed.

## Reusable prompt

> Image 1 shows control shapes to avoid. Do not reproduce its layout or visual vocabulary. Exclude straight tracks with a travelling thumb of any shape, progress fills in troughs, capsule switches, standard checkbox squares, radio dots, pill buttons, outlined fields with floating labels and dropdown chevrons. Invent a silhouette for the function. Make the value change the object itself. Show the same control at low and high values in the same footprint, labelled and readable without relying on hue. Use image 2 only for its materials, palette and typography.

For implementation, keep accessible semantics, focus, keyboard precision and touch targets. Check whether someone can tell what to grab and which direction increases the value. Reserve a usable target even at zero.

## Capture

From the UI workspace, point the last argument at a trusted local Angular workspace with Angular Material 20 already installed.

```powershell
ae.cmd queue run --parallel --short --label "ui control reference" -- node tools/control-reference/capture.mjs D:/code/brunos-space-program
```

The local outputs are `artifacts/game-ui/control-reference/light.png` and `dark.png`. The script uses the UI workspace's existing Playwright and esbuild, with Angular packages resolved together from the supplied workspace. It runs a separate page in Chromium for each stock Material theme. Roboto falls back to Arial offline. The browser examples use checkboxes for switches and a pair of buttons for mode selection. The comparison covers shape and state, with room allocated for controls in each column.
