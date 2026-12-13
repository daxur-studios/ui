import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { FlightLevelStyle } from './level';

/** Keep paint servers local to each control so two surface palettes can coexist. */
let nextDipId = 0;
/** The range has one fixed fin at each whole percentage, including the two limits. */
const MAX_LEVEL = 100;
/** One percentage point in the rail's 600-unit SVG coordinate system. */
const PITCH = 6;
/** Sixteen steps either side of the selected value match the 96-unit cubic radius. */
const SIDE_FINS = 16;
/** Half the vertical drop leaves room for angled fins on a 48px target. */
const RISE = 13;
/** Dimensions and inclination of the polished faces as they open around the bend. */
const PROFILE = { taper: 1.8, tilt: 27, tip: 2, height: 17, width: 3, flare: 4 };

/** Sample the rail cubic at a fixed station as the bend passes underneath it. */
function section(distance: number) {
  const offset = distance / SIDE_FINS;
  const t = (offset + 1) / 2;
  const envelope = Math.sin(Math.PI * t) ** PROFILE.taper;
  return {
    y: RISE * (2 * t * t * (3 - 2 * t) - 1),
    tilt: PROFILE.tilt * envelope + 'deg',
    rx: PROFILE.width + PROFILE.flare * envelope,
    ry: PROFILE.tip + PROFILE.height * envelope,
  };
}

/** Reuse the sampled cross sections without allocating geometry for each input event. */
const SECTIONS = Array.from({ length: 2 * SIDE_FINS + 1 }, (_, i) => section(i - SIDE_FINS));
/** Outside the bend, a fin folds into the high or low straight section. */
const HIGH = { y: -RISE, tilt: '0deg', rx: 0, ry: 0 };
/** The part of the rail ahead of the bend sits lower. */
const LOW = { ...HIGH, y: RISE };
/** Continue past the endpoints into the thumb margins so the wave meets the clip cleanly. */
const OVERHANG = 8;
/** Stable identities and horizontal centres, including the thumb margins. */
const STATIONS = Array.from({ length: MAX_LEVEL + OVERHANG * 2 + 1 }, (_, i) => i - OVERHANG);

/** A full-width lattice. Only the bare ribbon moves horizontally. */
@Component({
  selector: 'ui-flight-dip',
  host: { 'aria-hidden': 'true', '[attr.data-style]': 'variant()' },
  templateUrl: './flight-dip.html',
  styleUrl: './flight-dip.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlightDip {
  readonly variant = input.required<FlightLevelStyle>();
  readonly level = input.required<number>();
  protected readonly id = 'ui-dip-' + nextDipId++;
  protected readonly pitch = PITCH;
  protected readonly bend = computed(() => 'translate(' + this.level() * PITCH + ')');
  /** Paint the selected station last so its orange face remains legible between neighbours. */
  protected readonly stations = computed(() => {
    const centre = this.level();
    return [...STATIONS.filter((i) => i !== centre), centre];
  });

  protected profile(index: number) {
    const distance = index - this.level();
    return SECTIONS[distance + SIDE_FINS] ?? (distance < 0 ? HIGH : LOW);
  }
}
