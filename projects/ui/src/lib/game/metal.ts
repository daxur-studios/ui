import { createSigilRng } from '../sigil/sigil-rng';

/** Each part has its own protected interior. Rails grow between fixed-size terminals. */
export type MetalPart = 'crest' | 'rail' | 'gem' | 'button' | 'corner';

/** The crest is authored around the centre of a 600 by 156 design space. */
const CREST_WIDTH = 600;
const CREST_HEIGHT = 156;
/** A hollow eight-ray star. Alternate long and short rays meet in concave arcs. */
function eye(ctx: CanvasRenderingContext2D, radius: number) {
  const rays = 8;
  const pitch = (Math.PI * 2) / rays;
  for (const scale of [1, 0.42]) {
    ctx.beginPath();
    for (let i = 0; i < rays; i++) {
      const a = i * pitch;
      const r = radius * scale;
      const tip = (i % 2 ? 0.65 : 1) * r;
      const next = (i % 2 ? 1 : 0.65) * r;
      const neck = (scale === 1 ? 0.31 : 0.58) * r;
      if (!i) ctx.moveTo(tip, 0);
      ctx.bezierCurveTo(
        neck * Math.cos(a),
        neck * Math.sin(a),
        neck * Math.cos(a + pitch),
        neck * Math.sin(a + pitch),
        next * Math.cos(a + pitch),
        next * Math.sin(a + pitch),
      );
    }
    ctx.globalCompositeOperation = scale === 1 ? 'source-over' : 'destination-out';
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Fused, tapering crescents wrap negative space. Seeded joints drive adjoining curves together. */
function wings(ctx: CanvasRenderingContext2D, seed: number) {
  const rng = createSigilRng(seed);
  const joint = rng.range(106, 131);
  const lift = rng.range(-65, -39);
  const fork = rng.range(168, 193);
  const inner = rng.range(-62, -32);
  const hooked = rng.chance(0.55);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const ink = (d: string) => ctx.fill(new Path2D(d));
    // Spine with a recurved opening along the lower edge.
    ink(`M22 0 C73 5 ${joint + 6} 2 ${joint - 14} ${inner}
      Q${joint + 4} -3 ${joint + 23} -4 Q${joint + 43} -4 ${fork - 8} -22
      C${fork - 32} 6 ${fork + 8} 9 ${fork + 22} 4
      C${fork + 10} 13 ${joint + 4} -8 ${joint + 17} 28
      Q${joint + 5} 5 ${joint - 5} 6 Q${joint - 27} 6 ${joint + 2} 45 C${joint - 31} 7 83 6 22 0`);
    // The two horns meet near the outer joint. A cut in the upper horn catches the sky.
    ink(`M${fork - 38} 2 C${fork + 15} 17 ${fork + 3} -22 ${fork - 17} ${lift}
      Q${fork + 11} -22 ${fork + 11} -39 Q${fork + 8} -3 ${fork + 23} -6
      C245 -13 210 -54 296 -67 C231 -52 259 -36 222 -10
      Q197 9 225 8 C248 7 266 -10 282 -37
      Q254 26 ${fork + 21} 16 Q${fork + 6} 15 ${fork + 36} 43
      C${fork - 2} 18 ${fork + 27} 7 ${fork - 38} 2`);
    ink(
      `M${fork + 2} 6 C${fork + 34} 10 ${fork + 32} -41 ${fork + 17} -60 Q${fork + 32} -44 ${fork + 30} -36 Q${fork + 33} -28 248 -41 Q${fork + 26} -24 ${fork + 37} -9Z`,
    );
    // A split barb on the underside grows back towards the eye.
    ink(
      `M${joint - 6} 4 Q${joint + 27} -2 ${joint + 45} 21 Q${joint + 19} 4 ${joint + 21} 26 Q${joint + 16} 10 ${joint - 6} 4`,
    );
    ink(`M29 0 C97 0 42 -48 99 -72 C56 -41 75 1 ${joint} -3
      Q89 -1 92 -25 Q91 -9 112 -4 Q73 -2 80 17 Q87 36 97 47 Q70 29 68 17 Q66 4 29 0`);
    ink(`M63 -3 C85 -20 29 -20 36 -60 Q37 -40 54 -36 Q66 -33 57 -53 C72 -27 52 -40 81 -12 L74 1Z`);
    ink(`M23 2 Q57 3 62 22 Q48 8 45 18 Q41 33 26 38 Q54 11 23 2`);
    if (hooked)
      ink(
        `M69 7 C84 41 ${joint + 5} 52 ${fork + 10} 27 C${fork - 27} 52 ${joint + 61} 35 ${joint + 68} 59 Q${joint + 59} 39 ${joint + 38} 54 Q${joint + 18} 65 ${joint + 45} 73 C${joint} 72 ${joint + 41} 39 ${joint - 13} 46 Q${joint - 39} 47 82 65 Q90 49 69 7`,
      );
    else
      ink(
        `M68 8 C97 63 ${joint + 23} 28 ${fork + 5} 50 Q${fork - 27} 35 ${fork - 18} 68 Q${fork - 27} 47 ${joint} 46 Q85 45 90 68 Q87 48 68 8`,
      );
    ctx.restore();
  }
  eye(ctx, 71);
}

/** Corner filigree fans out along two perpendicular edges without entering the content box. */
function corner(ctx: CanvasRenderingContext2D, seed: number) {
  const reach = createSigilRng(seed).range(57, 92);
  for (const flip of [false, true]) {
    ctx.save();
    if (flip) ctx.transform(0, 1, 1, 0, 0, 0);
    ctx.fill(
      new Path2D(
        `M1 1 Q19 21 36 15 Q49 11 44 1 Q48 15 ${reach} 8 Q62 15 81 22 C52 11 19 20 20 54 Q19 19 1 1 M22 23 Q46 14 64 33 Q38 14 35 40 Q37 27 22 23`,
      ),
    );
    ctx.restore();
  }
  ctx.translate(20, 20);
  eye(ctx, 20);
}

/** Assemble both mirrored ends in the same mask for continuous highlights at the seams. */
function edge(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  button: boolean,
  seed: number,
) {
  const gap = button ? height * 0.29 : height * 0.09;
  const reach = createSigilRng(seed).range(39, 64);
  for (const direction of [-1, 1]) {
    ctx.save();
    ctx.translate(direction === 1 ? 0 : width, height / 2);
    ctx.scale(direction, 1);
    for (const vertical of [-1, 1]) {
      ctx.save();
      ctx.scale(1, vertical);
      ctx.fill(
        new Path2D(`M0 0 C35 1 13 ${gap + 5} ${reach} ${gap - 1}
      L${width / 2 + 1} ${gap - 1} L${width / 2 + 1} ${gap + 1}
      Q${reach} ${gap} ${reach - 8} ${gap + 3} Q37 ${gap + 2} 34 ${height * 0.48}
      Q34 ${gap + 2} 23 ${gap} Q13 1 0 0`),
      );
      ctx.fill(
        new Path2D(
          `M1 0 Q21 -2 11 ${height * 0.43} Q21 ${gap - 2} 38 ${gap} Q20 ${gap - 3} 31 0 Q20 7 1 0`,
        ),
      );
      ctx.restore();
    }
    ctx.translate(17, 0);
    eye(ctx, button ? 21 : 15);
    ctx.restore();
  }
}

/** Inflate a union mask by diffusing its height with zero-height holes and boundary.
 * Sampling a high-contrast sky along the resulting normals makes reflections follow every branch.
 */
function relief(image: ImageData, part: MetalPart) {
  const { data, width: w, height: h } = image;
  const pixels = w * h;
  let field = new Float32Array(pixels);
  let next = new Float32Array(pixels);
  const active: number[] = [];
  /** Squared normal depth controls the bevel at different widths. */
  const depth = part === 'crest' ? 48 : 18;
  /** Channel count for unpremultiplied canvas pixels. */
  const stride = 4;
  /** Wide joints need more diffusion than rails and small terminals. */
  const passes = part === 'crest' ? 96 : 32;
  for (let i = w + 1; i < pixels - w - 1; i++) {
    if (data[i * stride + 3] && i % w && i % w !== w - 1) active.push(i);
  }
  for (let pass = 0; pass < passes; pass++) {
    for (const i of active) {
      next[i] =
        (data[i * stride + 3] / 255) *
        (1 + (field[i - 1] + field[i + 1] + field[i - w] + field[i + w]) * 0.25);
    }
    [field, next] = [next, field];
  }
  for (const i of active) {
    const x = field[i - 1] - field[i + 1];
    const y = field[i - w] - field[i + w];
    const normal = Math.sqrt(x * x + y * y + depth);
    const sky =
      (y + 0.36 * x) / normal + 0.16 * Math.sin((i % w) * 0.046 + Math.floor(i / w) * 0.11);
    const reflection = (centre: number, spread: number) =>
      Math.exp(-(((sky - centre) / spread) ** 2));
    const edge = Math.max(0, 1 - field[i] / 4);
    const light =
      17 +
      191 * reflection(-0.68, 0.25) +
      180 * reflection(-0.38, 0.065) +
      225 * reflection(0.25, 0.11) +
      98 * reflection(0.83, 0.17) +
      130 * edge;
    const violet = reflection(0.58, 0.19);
    data[i * stride] = light * 0.94 + violet * 58;
    data[i * stride + 1] = light + violet * 32 + reflection(-0.12, 0.2) * 46;
    data[i * stride + 2] = light * 1.06 + violet * 99 + reflection(-0.12, 0.23) * 92;
  }
}

/** Paint only on resize or seed changes. No external artwork or per-frame lighting pass. */
export function paintMetal(canvas: HTMLCanvasElement, part: MetalPart, seed: number) {
  /** Supersample the needle tips even on standard density displays. */
  const scale = 2;
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  ctx.scale(scale, scale);
  if (part === 'crest') {
    ctx.translate(w / 2, h / 2);
    const fit = Math.min(w / CREST_WIDTH, h / CREST_HEIGHT);
    ctx.scale(fit, fit);
    wings(ctx, seed);
  } else if (part === 'corner') {
    ctx.scale(w / 100, h / 100);
    corner(ctx, seed);
  } else if (part === 'gem') {
    ctx.translate(w / 2, h / 2);
    eye(ctx, Math.min(w, h) / 2);
  } else edge(ctx, w, h, part === 'button', seed);
  const mask = ctx.getImageData(0, 0, canvas.width, canvas.height);
  relief(mask, part);
  ctx.putImageData(mask, 0, 0);
  canvas.dataset['painted'] = String(seed);
}
