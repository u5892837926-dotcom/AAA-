import { readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { moveActor, streetBounds, strideLength, type Facing } from '../engine/streetMotion';
import { samplePose } from './heroFrames';
import { stripPath, directions, frameHeight, frameWidth, cycleFrames } from './paperAtlas';

const npcs: { id: string; portraitKey: string }[] = JSON.parse(
  readFileSync('public/data/npcs.json', 'utf8'),
);
const walkers = readdirSync('public/assets/sprites/walkers')
  .filter((key) => key.endsWith('.png'))
  .map((key) => key.slice(0, -4));
const paths = [
  'hero/hero',
  ...npcs.map((n) => 'npcs/' + n.id),
  ...walkers.map((n) => 'walkers/' + n),
];
const views = Object.keys(directions) as Facing[];

// Read the generator's RGBA8, filter-zero PNGs without adding an image dependency.
function cells(file: string, width: number, height: number, count = 1) {
  const png = readFileSync('public/' + file);
  expect(png.toString('ascii', 1, 4)).toBe('PNG');
  expect(png.readUInt32BE(16)).toBe(width * count);
  expect(png.readUInt32BE(20)).toBe(height);
  const start = png.indexOf('IDAT');
  const rows = inflateSync(png.subarray(start + 4, start + 4 + png.readUInt32BE(start - 4)));
  const pitch = width * count * 4 + 1;
  expect(rows.length).toBe(pitch * height);
  return Array.from({ length: count }, (_, i) =>
    Buffer.concat(
      Array.from({ length: height }, (_, y) => {
        const x = y * pitch + 1 + i * width * 4;
        return rows.subarray(x, x + width * 4);
      }),
    ),
  );
}

function frames(key: string, facing: Facing) {
  const path = stripPath('./assets/sprites/' + key + '.png', facing)!;
  return cells(path, frameWidth, frameHeight, cycleFrames + 1);
}

describe('paper actor artwork', () => {
  it('covers the entire data roster and retains matching front art for static consumers', () => {
    expect(npcs).toHaveLength(27);
    expect(walkers).toHaveLength(8);
    for (const key of paths) {
      const [idle] = cells('assets/sprites/' + key + '.png', frameWidth, frameHeight);
      expect(frames(key, 'down')[0].equals(idle), key).toBe(true);
    }
  });
  it('uses the same ink, face and shoulders for all contact avatars, including legacy aliases', () => {
    const seen = new Set<string>();
    for (const n of npcs) {
      const [avatar] = cells('assets/' + n.portraitKey + '.png', 40, 40);
      const [alias] = cells('assets/portraits/npcs/' + n.id + '.png', 40, 40);
      expect(alias.equals(avatar)).toBe(true);
      seen.add(avatar.toString('base64'));
      const [front] = frames('npcs/' + n.id, 'down');
      let mismatch = 0;
      for (let y = 0; y < 37; y++)
        for (let x = 4; x < 44; x++) {
          const pixel = front.readUInt32BE((y * frameWidth + x) * 4);
          if (pixel && pixel !== avatar.readUInt32BE(((y + 3) * 40 + x - 4) * 4)) mismatch++;
        }
      expect(mismatch, n.id).toBe(0);
    }
    expect(seen.size).toBe(27);
  });
  it.each(views)(
    'contains distinct idle and eight walk poses facing %s without side clipping',
    (facing) => {
      for (const key of paths) {
        const strip = frames(key, facing);
        expect(new Set(strip.map((f) => f.toString('base64'))).size, key).toBe(9);
        for (const frame of strip) {
          const marginFree = Array.from(
            { length: frameHeight },
            (_, i) => i * frameWidth * 4,
          ).every((offset) => !frame[offset + 3] && !frame[offset + frameWidth * 4 - 1]);
          expect(marginFree, key).toBe(true);
          expect(frame.subarray(-frameWidth * 4 * 3).includes(255), key).toBe(true);
        }
      }
    },
  );
  it('does not mirror the opposite profile for any frame', () => {
    for (const key of paths) {
      const right = frames(key, 'right');
      frames(key, 'left').forEach((f, i) => {
        const flipped = Buffer.alloc(f.length);
        for (let y = 0; y < frameHeight; y++)
          for (let x = 0; x < frameWidth; x++)
            flipped.writeUInt32BE(
              f.readUInt32BE((y * frameWidth + x) * 4),
              (y * frameWidth + frameWidth - 1 - x) * 4,
            );
        expect(flipped.equals(right[i]), key).toBe(false);
      });
    }
  });
  it('keeps a single actor for origin and wealth paths', () => {
    for (const id of ['urban_village_youth', 'entrepreneur', 'tycoon'])
      expect(stripPath('./assets/sprites/hero/' + id + '.png', 'up')).toBe(
        './assets/sprites/hero/4dir/hero_back.png',
      );
  });
});
describe('street gait', () => {
  it('uses each column once per stride and idles at any point', () => {
    for (let i = 0; i < cycleFrames; i++) {
      const d = ((i + 0.5) * strideLength) / cycleFrames;
      expect(samplePose(d, true).column).toBe(i + 1);
      expect(samplePose(d + strideLength, true)).toEqual(samplePose(d, true));
      expect(samplePose(d, false)).toEqual({ column: 0, step: 0, bob: 0 });
    }
  });
  it('locks the stance foot to the pavement within one texel of the nearest sampled contact', () => {
    for (const facing of ['left', 'right'] as const) {
      const strip = frames('hero/hero', facing);
      for (const k of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const row = strip[1 + k].subarray(-frameWidth * 4);
        const xs = Array.from({ length: frameWidth }, (_, i) => i - 24).filter(
          (x) => row[(24 + x) * 4 + 3],
        );
        const toeCenter = (xs[0] + xs.at(-1)!) / 2;
        const expected = 16 - ((k % 4) * strideLength * 2) / cycleFrames;
        expect(Math.abs(toeCenter * (facing === 'left' ? -1 : 1) - expected)).toBeLessThanOrEqual(
          1,
        );
      }
    }
  });
  it('uses only actual movement and returns to the last facing on collision', () => {
    const actor = { x: 0, y: 128, stride: 0, facing: 'down' as Facing };
    const solid = { x0: 6, x1: 40, y0: 0, y1: 300 };
    const step = moveActor(actor, { x: 1, y: 0 }, 0.05, streetBounds, [solid]);
    expect(samplePose(step.stride, step.moving).column).toBe(2);
    const stopped = moveActor(step, { x: 1, y: 0 }, 0.05, streetBounds, [solid]);
    expect(stopped.facing).toBe('right');
    expect(samplePose(stopped.stride, stopped.moving).column).toBe(0);
  });
});
