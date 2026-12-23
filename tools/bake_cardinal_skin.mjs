// Bake the original procedural scale pattern into two lossless RGB textures.
// Run with node tools/bake_cardinal_skin.mjs after npm ci.
import { writeFile } from 'node:fs/promises';
import { MathUtils } from 'three';
import sharp from 'sharp';

const { clamp, lerp, smoothstep } = MathUtils;
const width = 1024;
const height = 512;
const colors = new Uint8Array(width * height * 3);
const surface = new Uint8Array(colors.length);

const side = [158, 162, 143];
const back = [105, 110, 82];
const belly = [208, 205, 185];
const red = [207, 26, 36];
const blue = [38, 207, 239];

function hash(x, y) {
  let value = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

for (let y = 0; y < height; y += 1) {
  const v = (y + .5) / height;
  const row = Math.floor(v * 14);
  const across = (v * 14 - row - .5) * 2;
  const rowFade = 1 - smoothstep(Math.abs(across), .65, 1.03);
  const rowShift = .5 * (row & 1) - .38 * across * across;
  for (let x = 0; x < width; x += 1) {
    const u = (x + .5) / width;
    const offset = (y * width + x) * 3;
    const shoulder = smoothstep(u, .07, .43);
    const stripeCenter = .552 + .095 * shoulder + .015 * smoothstep(u, .52, .9) - .012 * smoothstep(u, .83, 1);
    const stripeWidth = .019 + .027 * smoothstep(u, .15, .41) - .016 * smoothstep(u, .75, 1);
    const stripeDistance = Math.abs(v - stripeCenter - .0038 * Math.sin(u * 123));
    const iridescence = (1 - smoothstep(stripeDistance, stripeWidth * .64, stripeWidth))
      * smoothstep(u, .11, .24) * (1 - smoothstep(u, .92, .995));
    const redFloor = .406 - .139 * shoulder + .032 * smoothstep(u, .57, .85)
      + .008 * Math.sin(u * 73);
    const redFlank = smoothstep(v, redFloor - .028, redFloor + .035)
      * (1 - smoothstep(v, stripeCenter - .034, stripeCenter - .016))
      * (1 - smoothstep(u, .755, .9));
    const backTone = smoothstep(v, stripeCenter + .04, .88);
    const bellyTone = 1 - smoothstep(v, .23, .47);
    const scaleMask = (1 - smoothstep(u, .72, .89)) * smoothstep(u, .018, .135);
    const column = u * 30 + rowShift + .028 * Math.sin(51 * u + row * 1.9);
    const phase = column - Math.floor(column);
    const scaleCoverage = scaleMask * rowFade * (.69 + .31 * hash(Math.floor(column), row));
    // Toward the tail, each scale ends in a curved lip with the next scale tucked under it.
    const scaleFace = smoothstep(phase, .055, .23) * (1 - smoothstep(phase, .36, .99)) * scaleCoverage;
    const scaleLip = (1 - smoothstep(Math.abs(phase - .145), .024, .105)) * scaleCoverage;
    const scaleGap = (1 - smoothstep(Math.min(phase, 1 - phase), .013, .079)) * scaleCoverage;
    const scalesTint = (scaleFace - .28 * scaleMask) * (12 + 12 * backTone + 8 * iridescence)
      + scaleLip * (20 + 7 * backTone + 4 * iridescence) - 16 * scaleGap;

    const gillEdge = u - (.748 + 1.05 * (v - .52) ** 2);
    const gillMask = smoothstep(v, .255, .395) * (1 - smoothstep(v, .63, .76));
    const gillCrease = Math.exp(-((gillEdge * 153) ** 2)) * gillMask;
    const gillRim = Math.exp(-(((gillEdge - .014) * 97) ** 2)) * gillMask;
    const gillPlate = smoothstep(gillEdge, .010, .072) * (1 - smoothstep(u, .87, .96)) * gillMask;
    const mouth = Math.exp(-(((v - .466 - .026 * (1 - u)) * 129) ** 2)) * smoothstep(u, .928, .983);
    const mineral = (hash(x, y) - .5) * 1.8 + (hash(Math.floor(u * 41), Math.floor(v * 20)) - .5) * 5 * scaleMask;
    for (let channel = 0; channel < 3; channel += 1) {
      const base = lerp(lerp(side[channel], back[channel], backTone), belly[channel], bellyTone);
      const silver = lerp(base, belly[channel], .31 * gillPlate);
      const pigment = lerp(lerp(silver, red[channel], redFlank * .96), blue[channel], iridescence * .97);
      const tone = pigment * (1 - .29 * gillCrease - .22 * mouth) + scalesTint + 17 * gillRim + mineral;
      colors[offset + channel] = Math.round(clamp(tone, 0, 255));
    }
    // Keep colors opaque. Decoders may discard RGB at zero alpha.
    surface[offset + 2] = Math.round(iridescence * 255);
    surface[offset] = Math.round(255 * (.43 + .29 * scaleFace + .12 * scaleLip
      - .088 * scaleGap - .10 * gillCrease + .055 * gillRim));
    surface[offset + 1] = Math.round(255 * (.60 - .14 * iridescence - .09 * scaleFace
      - .13 * scaleLip - .065 * gillRim));
  }
}

const root = new URL('../assets/fish/', import.meta.url);
const inline = [];
for (const [name, data] of [['cardinal-color', colors], ['cardinal-surface', surface]]) {
  const encoded = await sharp(data, { raw: { width, height, channels: 3 } })
    .webp({ lossless: true, effort: 6 }).toBuffer();
  const decoded = await sharp(encoded).raw().toBuffer();
  if (!decoded.equals(data)) throw new Error(name + ' failed lossless round trip');
  await writeFile(new URL(name + '.webp', root), encoded);
  inline.push('data:image/webp;base64,' + encoded.toString('base64'));
  console.log(name, width, height, encoded.length, 'bytes');
}
// file:// cannot upload local images directly to WebGL in some browsers.
await writeFile(new URL('cardinal-skin.js', root),
  'window.AQUARIUM_CARDINAL_SKIN = ' + JSON.stringify(inline) + ';\n');
