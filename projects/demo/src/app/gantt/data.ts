import type { TimelineRow, TimelineBar, TimelineLink } from '@daxur-studios/ui';

/** Preserve app metadata on every proposed edit. */
export interface Segment extends TimelineBar {
  code: string;
  /** A local replacement belongs to one occurrence, even after a move. */
  crew?: import('./dispatch').Pair;
  /** Station identifiers stay stable when a host changes the bar caption. */
  route?: { from: string; to: string };
  /** Empty repositioning leg in this mock schedule. */
  positioning?: boolean;
  /** A one-off local addition has no occurrence in the repeating sample schedule. */
  inserted?: boolean;
  /** Independent mock departure and arrival estimates in absolute UTC minutes. */
  report?: { start: number; end: number };
  /** Daily overview counts flag cells that contain selected bookings. */
  hasSelection?: boolean;
  kind: 'leg' | 'standby' | 'service' | 'cue' | 'video' | 'audio';
}
export interface Track extends TimelineRow {
  detail: string;
  group: string;
}

/** Four fictional flights without customers. */
const POSITIONING = new Set(['DX 220', 'DX 407', 'DX 503', 'DX 721']);

/** Local examples only. Times in minutes after midnight UTC or integer frames. */
function segment(
  row: string,
  code: string,
  label: string,
  start: number,
  end: number,
  kind: Segment['kind'] = 'leg',
  locked = false,
): Segment {
  const [from, to] = label.split(' → ');
  return {
    route: kind === 'leg' && from && to ? { from, to } : undefined,
    row,
    id: code,
    positioning: POSITIONING.has(code),
    code,
    label,
    start,
    end,
    kind,
    movable: !locked,
    resizable: !locked && start !== end,
  };
}

/** Aircraft and team tracks deliberately include very short turnarounds. */
export const fleet: Track[] = [
  ['G-AX01', 'A320 · Heathrow'],
  ['G-AX02', 'A321 · Edinburgh'],
  ['G-AX03', 'A320 · Paris'],
  ['G-AX04', 'A319 · Dublin'],
  ['G-AX05', 'A321 · Madrid'],
  ['G-AX06', 'A320 · Berlin'],
  ['G-AX07', 'A319 · Athens'],
  ['G-AX08', 'A321 · Bristol'],
  ['G-AX09', 'A320 · Milan'],
  ['G-AX10', 'A319 · Vienna'],
].map(([label, detail]) => ({ id: label, label, detail, group: detail.split(' · ')[0] }));
/** A small rotation with a crew connection between aircraft and a standby alternative. */
export const flights = [
  segment('G-AX01', 'DX 104', 'LHR → AMS', 375, 465, 'leg', true),
  segment('G-AX01', 'DX 105', 'AMS → LHR', 510, 600),
  segment('G-AX01', 'DX 208', 'LHR → BCN', 655, 785),
  segment('G-AX02', 'DX 220', 'EDI → LHR', 410, 490),
  segment('G-AX02', 'DX 304', 'LHR → CDG', 555, 635),
  segment('G-AX02', 'DX 305', 'CDG → LHR', 687, 767),
  segment('G-AX03', 'MX 01', 'Line check', 360, 435, 'service', true),
  segment('G-AX03', 'DX 406', 'CDG → LIS', 460, 610),
  segment('G-AX03', 'SB 03', 'Reserve crew', 535, 660, 'standby'),
  segment('G-AX03', 'DX 407', 'LIS → CDG', 700, 850, 'leg', true),
  segment('G-AX04', 'DX 502', 'DUB → MAN', 390, 455),
  segment('G-AX04', 'MX 04', 'Refuel', 467, 475, 'service'),
  segment('G-AX04', 'DX 503', 'MAN → DUB', 493, 558),
  segment('G-AX04', 'SB 04', 'Standby', 620, 730, 'standby'),
  segment('G-AX05', 'DX 612', 'MAD → CDG', 366, 483),
  segment('G-AX05', 'DX 614', 'CDG → ZRH', 535, 610),
  segment('G-AX05', 'MX 05', 'Cabin check', 660, 755, 'service'),
  segment('G-AX06', 'SB 06', 'Reserve crew', 371, 470, 'standby'),
  segment('G-AX06', 'DX 721', 'BER → LHR', 495, 610),
  segment('G-AX06', 'DX 722', 'LHR → BER', 679, 794),
  segment('G-AX07', 'DX 800', 'ATH → FCO', 410, 537),
  segment('G-AX07', 'DX 801', 'FCO → ATH', 587, 714),
  segment('G-AX08', 'DX 910', 'BRS → LIS', 365, 515),
  segment('G-AX08', 'DX 911', 'LIS → BRS', 562, 712),
  segment('G-AX09', 'DX 413', 'MXP → LHR', 390, 510),
  segment('G-AX09', 'DX 414', 'LHR → MXP', 570, 690),
  segment('G-AX10', 'DX 513', 'VIE → BCN', 425, 570),
  segment('G-AX10', 'DX 514', 'BCN → VIE', 645, 790),
];
/** A link enforces chronological order in the flight planner. */
export const connections: TimelineLink[] = [
  ['DX 104', 'DX 105'],
  ['DX 105', 'DX 208'],
  ['DX 220', 'DX 304'],
  ['DX 304', 'DX 305'],
  ['DX 406', 'DX 407'],
  ['DX 612', 'DX 614'],
  ['DX 614', 'MX 05'],
  ['DX 503', 'MX 05'],
  ['DX 721', 'DX 722'],
  ['DX 800', 'DX 801'],
  ['DX 910', 'DX 911'],
].map(([from, to]) => ({ from, to }));

/** A second application of the same viewport. */
export const tracks: Track[] = [
  { id: 'V2', group: 'Picture', label: 'V2', detail: 'Titles' },
  { id: 'V1', group: 'Picture', label: 'V1', detail: 'Footage' },
  { id: 'A1', group: 'Audio', label: 'A1', detail: 'Voice' },
  { id: 'A2', group: 'Audio', label: 'A2', detail: 'Sound bed' },
  { id: 'FX', group: 'Other', label: 'FX', detail: 'Overlays', overlap: 'overlay' },
  { id: 'M', group: 'Other', label: 'Cues', detail: 'Markers' },
];
export const clips = [
  segment('V2', 'T01', 'Opening title', 12, 105, 'video'),
  segment('V2', 'T02', 'Credits', 350, 441, 'video'),
  segment('V1', 'V01', 'Taxi', 0, 130, 'video'),
  segment('V1', 'V02', 'Lift off', 130, 268, 'video'),
  segment('V1', 'V03', 'Clouds', 268, 450, 'video'),
  segment('A1', 'A01', 'Departure', 22, 172, 'audio'),
  segment('A1', 'A02', 'Welcome', 151, 260, 'audio'),
  segment('A1', 'A03', 'Arrival', 288, 412, 'audio'),
  segment('A2', 'B01', 'Engine ambience', 0, 450, 'audio'),
  segment('FX', 'F01', 'Grain', 0, 250, 'service'),
  segment('FX', 'F02', 'Bloom', 190, 450, 'standby'),
  segment('M', 'M01', 'Cut', 130, 130, 'cue'),
  segment('M', 'M02', 'Cut', 268, 268, 'cue'),
];

/** Ripple follows footage cuts without moving independent audio, titles or cues. */
export const cuts: TimelineLink[] = [
  { from: 'V01', to: 'V02' },
  { from: 'V02', to: 'V03' },
];
