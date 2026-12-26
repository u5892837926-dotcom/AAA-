// Original 48x72 paper actors. Run with Node 22+ from the project root.
// Draw each pose on the integer grid. No input bitmaps, rotations or scaled body parts.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { dirname } from 'node:path';

const roster = JSON.parse(readFileSync('public/data/npcs.json', 'utf8'));
// Haircut, hair, jacket, inset, trim, costume details, complexion, portrait tile.
const cast = {
  hero: 'sweep 272f40 415063 f6f3ef bd9871 sling 0 567381',
  landlord: 'bun 643831 633f67 f6c892 eab851 keys gold specs 1 95614d',
  partner: 'tuft 432e2d 428684 fcf1da ed993d hood 0 546979',
  district_cop: 'crop 242335 354972 b0d1e5 e1bf66 police badge mature 1 526781',
  underground_boss: 'buzz 322633 38313c 742930 dfac51 scar gold beard 2 974d3d',
  angel_investor: 'part 363340 384961 f3eee4 ab5240 suit pen specs silver 1 53716f',
  old_classmate: 'spike 693f2e e9973b f9eacc d85639 hood stripe 1 91544e',
  rival: 'part 694432 e2d6b9 4b353d a43b39 suit square 0 634e66',
  mystery_patron: 'slick 686273 373047 716182 e6ad51 mandarin shades beard 1 78644b',
  street_customer: 'tuft 382c36 557783 f8e6be b74c3a cap sling 1 577b73',
  tabloid_reporter: 'pony 713e2e c25037 f6edcf 334859 camera pin 0 526b81',
  old_thief: 'bald 87818a 575767 96795c d0a15f mandarin goatee mature 2 726655',
  auntie_wang: 'bun 443038 9b4032 fbe8c4 ecb566 apron curl silver 1 9b6542',
  dr_li: 'bob 3c3038 e5ebea 479f9c 49849a doctor specs 0 4a8191',
  brother_biao: 'slick 231f33 74283e e5c289 352531 suit beard gold 1 625476',
  sister_hong: 'long 862d38 972c48 272032 f0bd79 gold lipstick 0 6d394b',
  station_master_liu: 'crop 2d2b35 e99b27 384454 fff2b9 helmet vest stubble 2 4b687c',
  master_sun: 'crop 8e8780 82603c 464e4c d0a056 work goggles beard 2 547276',
  manager_zhou: 'part 302d3d 4e5560 fcf0e0 438781 suit specs badge 1 796752',
  captain_ma: 'buzz 312d36 4b5d4e c0cba3 dab86b police vest mature 2 73634c',
  teacher_he: 'long 563830 b58658 f7efe0 ae433e scarf specs 0 537773',
  old_hai: 'crop 65575b 305471 ebe8d3 e77b45 beanie beard stripe 2 667b89',
  director_zheng: 'slick 514545 627383 c9e3d9 f18b34 hardhat work silver 1 866453',
  manager_fang: 'bun 342c3e 2e4268 f8f3ee c64445 suit scarf gold 0 596c77',
  heipi: 'buzz 302633 423345 a33937 edab4b shades gold 2 7c4442',
  earring_bro: 'spike b07847 3f4b6b 242137 85cbca earring hood 0 74506a',
  fortune_chen: 'bald 918688 5a3a56 875457 e8bf6a mandarin shades goatee 1 8b5449',
  coach_zhuang: 'tuft 302737 b23d32 343548 f6ede2 band sport 2 456568',
  student: 'bob 342d41 42888c f8f1dc d65a37 pin sailor 0 916550',
  commuter: 'part 392e37 836450 efe4cd 394964 suit specs 1 72544b',
  auntie: 'bun 503945 c04c40 e6bd83 e4ac39 curl scarf 1 925746',
  elder: 'bald 9f9699 60766a f9e7c8 b69b63 mandarin mature 1 45646b',
  office_lady: 'long 613d34 91465a fde6c5 dca950 suit 0 865445',
  student_amber: 'tuft 543833 e19b42 f4f0d7 b54638 hood 0 88694c',
  auntie_navy: 'bun 302a39 404f7c f6dcbb bb5b47 scarf 1 754752',
  commuter_teal: 'part 3a343b 3e787c f4eed7 dbad59 work 1 426363',
};
const W = 48,
  H = 72,
  ink = '14141f',
  white = 'fff8e9',
  gold = 'f9c55d';
const mix = (a, b, t) =>
  [0, 2, 4]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
function ramp(c) {
  return [mix(c, ink, 0.69), mix(c, ink, 0.35), c, mix(c, 'f8e7dc', 0.22), mix(c, 'fff1d9', 0.46)];
}
function u32(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(id, ...parts) {
  const bytes = Buffer.concat([Buffer.from(id), ...parts]);
  return Buffer.concat([u32(bytes.length - 4), bytes, u32(crc32(bytes))]);
}
function png(path, grid) {
  const w = grid[0].length,
    h = grid.length,
    bytes = Buffer.alloc((1 + 4 * w) * h);
  grid.forEach((row, y) =>
    row.forEach((c, x) => {
      if (c) bytes.writeUInt32BE(parseInt(c + 'ff', 16), y * (1 + w * 4) + 1 + x * 4);
    }),
  );
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    Buffer.concat([
      Buffer.from('89504e470d0a1a0a', 'hex'),
      chunk('IHDR', u32(w), u32(h), Buffer.from([8, 6, 0, 0, 0])),
      chunk('IDAT', deflateSync(bytes, { level: 9 })),
      chunk('IEND'),
    ]),
  );
}

function pose(id, dir, frame) {
  const [cut, color, cloth, shirt, trim, ...tags] = cast[id].split(' ');
  tags.pop();
  const tone = Number(tags.pop()),
    has = (t) => tags.includes(t);
  const [rim, dark, base, light, shine] = ramp(cloth);
  const [hair0, hair1, hair, hair3] = ramp(color);
  const gleam = mix(hair, hair3, 0.55);
  const [edge, shade, blush, skin, skinLight] = [
    ['753f35', 'ca7758', 'edab85', 'ffdab5', 'ffe9cf'],
    ['713e38', 'b76746', 'da8f64', 'f1bb89', 'ffd6ac'],
    ['5c332f', '94492f', 'bd6947', 'd69263', 'f1af78'],
  ][tone];
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  let offset = 0;
  function dot(x, y, c) {
    x = Math.round(x) + 24;
    y = Math.round(y) + offset;
    if (y >= 0 && y < H && x >= 0 && x < W) grid[y][x] = c;
  }
  function box(c, x, y, w = 1, h = 1) {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) dot(x + i, y + j, c);
  }
  function line(c, x, y, u, v, r = 0) {
    const n = Math.max(Math.abs(u - x), Math.abs(v - y), 1);
    for (let i = 0; i <= n; i++)
      box(c, x + ((u - x) * i) / n, y + ((v - y) * i) / n, 1 + 2 * r, 1 + 2 * r);
  }
  function path(c, ...p) {
    for (let i = 2; i < p.length; i += 2) line(c, p[i - 2], p[i - 1], p[i], p[i + 1]);
  }
  function poly(c, ...p) {
    const ys = p.filter((_, i) => i % 2);
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const xs = [];
      for (let i = 0; i < p.length; i += 2) {
        const j = (i + 2) % p.length,
          a = p[i + 1],
          b = p[j + 1];
        if ((a <= y && b > y) || (b <= y && a > y))
          xs.push(Math.round(p[i] + ((p[j] - p[i]) * (y - a)) / (b - a)));
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k < xs.length; k += 2) box(c, xs[k], y, xs[k + 1] - xs[k] + 1);
    }
    path(c, ...p, p[0], p[1]);
  }
  function oval(c, x, y, w, h) {
    for (let i = -h; i <= h; i++) {
      let r = Math.round(w * Math.sqrt(1 - (i / (h + 0.27)) ** 2));
      box(c, x - r, y + i, r * 2 + 1);
    }
  }
  const side = dir === 'left' ? -1 : dir === 'right' ? 1 : 0,
    back = dir === 'back',
    front = dir === 'front';
  const walking = frame > 0,
    k = (frame + 7) % 8,
    bob = walking ? [1, 2, 1, 0][k % 4] : 0;
  const pants = has('work') ? '434554' : has('apron') ? '4a3a46' : '2b3547';
  const [jean0, jean1, jean, jean3] = ramp(pants);
  const bagNear = side === -1;
  // Stance foot travels 42 texels relative to the hips over half a cycle.
  // During recovery the knee leads and the heel clears the pavement.
  const pace = (s) => (walking ? (k + (s > 0 ? 0 : 4)) % 8 : 0);
  function leg(s) {
    const q = pace(s);
    const travel = walking
      ? (side ? [14, 4, -7, -17, -14, -9, 2, 10] : [11, 5, 0, -5, -10, -9, -2, 7])[q]
      : 0;
    const lift = walking ? [0, 0, 0, 0, 2, 6, 7, 3][q] : 0;
    const hip = side ? s * 2 : s * 5;
    const x = side ? side * travel + (walking ? 0 : s * 2) : hip;
    const y = 71 - lift - (side ? 0 : Math.max(0, Math.round(-travel * (back ? -1 : 1) * 0.32)));
    const knee = side
      ? Math.round((hip + x) * 0.5 + side * (walking ? [2, 3, 3, 1, 3, 5, 5, 4][q] : 0))
      : hip;
    const far = side && s === side;
    const fabric = far ? jean1 : jean;
    const top = 48 + bob;
    for (let i = top; i <= y - 4; i++) {
      const a = i - top,
        t = a / (y - 4 - top);
      const u = Math.round(
        t < 0.48 ? hip + ((knee - hip) * t) / 0.48 : knee + ((x - knee) * (t - 0.48)) / 0.52,
      );
      box(ink, u - 4, i, 9);
      box(fabric, u - 3, i, 7);
      box(far ? jean0 : jean1, u + 2, i, 2);
      box(far ? jean : mix(jean, jean3, 0.6), u - 3, i);
      if (i === y - 8 || i === y - 12) box(jean1, u + 1, i, 2);
    }
    // Cuff joins the shin even when the leg is fully extended.
    if (side && walking) line(jean1, Math.round(x + (knee - x) * 0.25), y - 6, x, y - 5, 1);
    box(ink, x - 4, y - 7, 9, 3);
    box(fabric, x - 3, y - 7, 7, 2);
    box(far ? jean1 : jean3, x - 3, y - 7, 4);
    const toe = x + side * 2 + (side || back ? 0 : s),
      w = side ? 6 : 5;
    box(ink, x - 4, y - 5, 9, 5);
    box(ink, toe - w, y - 3, w * 2 + 1, 4);
    box(jean0, toe - w + 1, y - 3, w * 2 - 1, 3);
    box(far ? '847d81' : 'ede3d6', toe - w + 1, y - 1, w * 2 - 1);
    box('85828a', toe + w - 2, y - 1, 2);
    box('4c5060', x - 3, y - 4, 5);
    if (!back) {
      box('aba8a5', x + side - 2, y - 4, 4);
      box('696a77', toe - 3, y - 3, 3);
    }
  }
  if (side) {
    leg(side);
    leg(-side);
  } else {
    leg(-1);
    leg(1);
  }
  offset = bob;
  function arm(s, far = false) {
    const q = pace(s),
      swing = walking ? [-8, -4, 3, 8, 9, 5, -1, -6][q] : 0;
    const wrist = side ? swing * side : s * (12 - Math.round(swing * (back ? -1 : 1) * 0.26));
    const elbow = side ? Math.round(wrist * 0.42 - 2 * side) : s * 12;
    const y = walking
      ? side
        ? 47 - Math.round(Math.abs(swing) * 0.36)
        : 46 - Math.round(swing * (back ? -1 : 1) * 0.37)
      : 47;
    const shoulder = side ? 0 : s * 10;
    oval(edge, wrist, y, 3, 3);
    oval(blush, wrist, y, 2, 2);
    box(skin, wrist - 2, y, 3, 2);
    for (let i = 31; i <= y - 1; i++) {
      const t = (i - 31) / (y - 1 - 31);
      const x = Math.round(
        t < 0.6
          ? shoulder + ((elbow - shoulder) * t) / 0.6
          : elbow + ((wrist - elbow) * (t - 0.6)) / 0.4,
      );
      const r = i === 31 ? 2 : i < 34 ? 3 : i >= y - 3 ? 3 : 4;
      const bare = has('sport') && i > 34;
      box(ink, x - r, i, r * 2 + 1);
      box(bare ? skin : far ? dark : base, x - r + 1, i, r * 2 - 1);
      box(bare ? shade : far ? rim : dark, x + r - 2, i, 2);
      box(bare ? skinLight : far ? base : light, x - r + 1, i);
      if (!bare) {
        if (i === 37 && (has('vest') || has('stripe') || has('sailor')))
          box(trim, x - r + 1, i, 2 * r - 1, 2);
        if (i === 40 || i === 42) box(dark, x - 2, i, 4);
        if (i === y - 2) box(rim, x - r + 1, i, r * 2 - 1);
      }
    }
    if (!far && !has('sport')) {
      box(shine, shoulder - 2, 32, 3);
      box(light, elbow - 2, 41, 3);
    }
  }
  if (side) arm(side, true);
  else {
    arm(-1);
    arm(1);
  }
  const w = side ? 7 : 9;
  poly(ink, -5, 26, 5, 26, w, 31, w + 1, 50, -w - 1, 50, -w, 31);
  poly(base, -5, 27, 5, 27, w - 1, 31, w, 49, -w, 49, 1 - w, 31);
  box(light, 1 - w, 32, 2, 14);
  box(dark, w - 2, 32, 3, 17);
  box(rim, -w, 48, 2 * w + 1, 2);
  box(light, 1 - w, 48, w);
  box(dark, 1 - w, 46, 3);
  box(ink, -6, 26, 13, 5);
  box(shade, -4, 26, 9, 5);
  box(blush, -3, 29, 7, 2);
  if (front) {
    poly(rim, -5, 30, 5, 30, 3, 49, -3, 49);
    poly(shirt, -4, 30, 4, 30, 2, 48, -2, 48);
    box(skin, -3, 30, 7);
    box(mix(shirt, ink, 0.22), -2, 31, 5);
    for (const s of [-1, 1]) {
      poly(dark, 5 * s, 27, 8 * s, 31, 6 * s, 34, 3 * s, 36, 3 * s, 32);
      path(light, 5 * s, 28, 7 * s, 31, 4 * s, 32, 3 * s, 36);
      path(rim, 9 * s, 43, 6 * s, 45);
      if (has('sling')) {
        path(light, 4 * s, 35, 4 * s, 46);
        path(dark, 5 * s, 35, 8 * s, 35, 8 * s, 39);
        line(shine, 5 * s, 44, 7 * s, 43);
        box('bdc3c9', 3 * s, 47);
      }
    }
    if (has('suit') || has('doctor')) {
      poly(shirt, -5, 30, 5, 30, 0, 41);
      poly(base, -3, 39, 0, 41, 3, 39, 3, 49, -3, 49);
      if (!has('doctor')) {
        box(trim, -1, 32, 3, 2);
        poly(trim, 0, 34, -1, 38, 0, 40, 1, 38);
      }
      for (const s of [-1, 1]) {
        path(rim, s * 6, 30, s * 5, 34, s * 6, 35, 0, 42);
        line(light, s * 5, 35, 0, 41);
      }
      box(gold, 0, 43);
      box(gold, 0, 46);
    }
    if (has('hood')) {
      for (const s of [-1, 1]) {
        line(white, 5 * s, 33, 4 * s, 38);
        box(ink, 4 * s, 39);
      }
    }
    if (has('mandarin')) {
      box(base, -4, 30, 9, 18);
      box(rim, 0, 31, 1, 17);
      for (const i of [33, 38, 43]) box(trim, -2, i, 5);
    }
    if (has('police') || has('work') || has('vest')) {
      box(base, -3, 33, 7, 15);
      box(rim, 0, 32, 1, 17);
      for (const s of [-1, 1]) {
        box(dark, s * 5 - 2, 36, 5, 5);
        box(light, s * 5 - 2, 36, 5);
        box(trim, s * 5, 37);
      }
    }
    if (has('square')) box(trim, 4, 36, 4, 2);
    if (has('badge') || has('pen')) {
      box('b8cdd4', 4, 35, has('pen') ? 1 : 4, 3);
      box(white, 4, 35, 2);
    }
    if (has('doctor')) {
      path('394657', -4, 30, -6, 33, -6, 37, -4, 39, -2, 37, -2, 35);
      path('394657', 4, 30, 6, 33, 6, 39);
      oval('48515c', 6, 39, 2, 2);
      oval('9dd7dc', 6, 39, 1, 1);
    }
  } else if (back) {
    box(dark, -w + 1, 34, w * 2 - 1);
    box(light, -w + 1, 35, w * 2 - 2);
    box(rim, -6, 28, 13, 2);
    box(light, -5, 28, 11);
    path(dark, 0, 36, 0, 47);
    if (has('sling')) {
      path(light, -7, 43, -5, 45, -1, 46);
      box(dark, 5, 32, 4);
      path(dark, 5, 47, 8, 45);
    }
    if (has('hood')) {
      poly(rim, -7, 29, 7, 29, 5, 36, 0, 38, -5, 36);
      poly(light, -6, 29, 6, 29, 4, 34, 0, 36, -4, 34);
    }
  } else {
    box(dark, side > 0 ? 5 : -7, 32, 3, 16);
    box(has('sling') ? shirt : trim, side * 7, 34, 1, 8);
    box(light, -5, 29, 9);
    line(ink, side * 7, 31, side * 6, 32);
  }
  if (has('vest') || has('sport')) {
    box(trim, -w, 41, 2 * w + 1, 2);
    box(rim, -w, 44, w * 2 + 1);
    if (back) box(trim, -5, 33, 11, 3);
  }
  if (has('apron')) {
    if (front) {
      for (const s of [-1, 1]) line(shirt, s * 6, 29, s * 4, 36, 1);
      poly(edge, -5, 34, 5, 34, 9, 54, -9, 54);
      poly(shirt, -4, 35, 4, 35, 8, 53, -8, 53);
      box(mix(shirt, base, 0.24), -5, 44, 11, 6);
      box(trim, -5, 44, 11);
      box(base, -2, 37, 5, 4);
      box(white, 0, 38, 1, 2);
    } else if (back) {
      line(shirt, -5, 30, 6, 42);
      line(shirt, 5, 30, -6, 42);
      box(shirt, -9, 42, 19, 2);
      path(shirt, -3, 47, 0, 43, 3, 47);
    } else {
      box(shirt, side * 6 - 1, 34, 3, 19);
      box(shirt, -6, 43, 13, 2);
    }
  }
  if (has('scarf') || has('sailor')) {
    box(trim, -6, 29, 13, 3);
    if (front) {
      line(trim, -1, 31, 3, 38, 1);
      box(white, -2, 31, 3, 2);
    }
  }
  if (has('keys') && front) {
    oval(gold, 7, 44, 3, 3);
    oval(dark, 7, 44, 2, 2);
    for (let i = 5; i <= 9; i += 2) box(gold, i, 46, 1, i === 7 ? 6 : 4);
  }
  if (has('camera') && front) {
    path(ink, -5, 30, 0, 41, 5, 30);
    box(ink, -5, 39, 11, 7);
    box('535465', -4, 40, 9, 2);
    oval(ink, 0, 42, 3, 3);
    oval('5595a3', 0, 42, 2, 2);
    box(white, -1, 41);
  }
  function satchel(x) {
    box(ink, x - 5, 45, 11, 10);
    box(hair0, x - 4, 46, 9, 8);
    box('34323a', x - 4, 46, 9, 4);
    box('575361', x - 4, 46, 7);
    box(ink, x - 5, 50, 11);
    box('b2a38e', x - 1, 49, 3, 3);
    box(white, x - 1, 49, 2);
    box(ink, x, 50);
  }
  if (has('sling')) {
    if (!side) {
      const s = front ? 1 : -1;
      line(ink, -6 * s, 30, 11 * s, 47, 1);
      line('393944', -6 * s, 30, 10 * s, 46);
      satchel(s * 12);
    } else {
      line(ink, -side * 3, 29, -side * 9, 46, 1);
      if (!bagNear) {
        // Only the gusset is visible behind the right hip.
        box(ink, -12, 45, 6, 10);
        box('32313e', -11, 46, 4, 7);
        box('515366', -11, 46, 4);
        box(hair0, -11, 50, 4);
        box(ink, -7, 45, 1, 6);
      }
    }
  }
  if (side) arm(-side);
  if (side && has('sling') && bagNear) satchel(7);

  // The crown is drawn last. Locks, bangs and accessories follow the actor's
  // anatomical side. Highlights stay at screen upper left on every view.
  const long = ['bob', 'long'].includes(cut);
  const tie = ['bun', 'pony'].includes(cut);
  const cropped = ['buzz', 'crop'].includes(cut);
  const old = cut === 'bald';
  const female = long || tie;
  function tuft(x, y, r) {
    oval(ink, x, y, r, r);
    oval(hair, x, y, r - 1, r - 1);
    path(gleam, x - r + 2, y, x - 2, y - r + 2, x + 1, y - r + 2);
  }
  if (cut === 'pony' && !back) {
    const x = side ? -side * 13 : 11;
    poly(
      ink,
      x - 3,
      10,
      x + 2,
      8,
      x + 4,
      14,
      x + 3,
      21,
      x + 5,
      26,
      x + 1,
      32,
      x - 3,
      30,
      x - 4,
      17,
    );
    poly(hair, x - 2, 10, x + 2, 11, x + 3, 17, x + 1, 24, x + 3, 28, x, 30, x - 2, 22);
    box(hair3, x - 2, 14, 2, 6);
    box(gold, x - 3, 12, 6, 2);
  }
  if (long && !front) {
    const r = cut === 'long' ? 34 : 27;
    const x = -side * 4;
    poly(ink, x - 10, 12, x + 10, 12, x + 12, r - 3, x + 8, r, x - 9, r, x - 12, r - 3);
    box(hair1, x - 10, 14, 21, r - 15);
    box(hair, x - 9, 17, 2, r - 19);
    box(hair, x + 8, 17, 2, r - 19);
  }
  const cx = -side,
    cy = tie ? 14 : 13;
  oval(ink, cx, cy, 14, back ? 13 : 12);
  oval(hair0, cx, cy, 13, back ? 12 : 11);
  oval(hair1, cx, cy - 2, 13, 10);
  oval(hair, cx - 1, cy - 3, 12, 8);
  function ear(x) {
    oval(edge, x, 20, 2, 3);
    oval(blush, x, 20, 1, 2);
    box(skinLight, x - 1, 18, 2);
    box(shade, x, 20, 1, 2);
    if (has('gold') || (has('earring') && ((x > 0 && !side) || side < 0))) {
      box(gold, x, 23, 2, 2);
      box(white, x, 23);
    }
  }
  function eye(x) {
    const brow = has('stubble') || has('beard') || has('scar') || has('sport') || cut === 'buzz';
    const y = 17;
    if (has('shades')) {
      box(ink, x - 3, y, 7, 4);
      box(ink, x - 2, y + 4, 5);
      line('545268', x - 2, y + 2, x, y);
      return;
    }
    box(hair0, x - 2, 15, 5, brow ? 2 : 1);
    box(white, x - 2, y + 1, 5, 3);
    box(ink, x - 2, y, 5);
    box(ink, x - 1, y, 2, 4);
    if (female) {
      box(ink, x + (x < 0 ? -3 : 3), y - 1);
      box('5b3841', x - 1, y + 3, 2);
      box(white, x - 1, y + 1);
      box('f1a183', x - 2, 22, 3);
    }
    if (has('specs') || has('goggles')) {
      const c = has('specs') ? '534047' : ink;
      path(c, x - 3, 17, x + 3, 17, x + 3, 20, x + 2, 21, x - 2, 21, x - 3, 20, x - 3, 17);
      box(white, x - 2, 18, 2);
    }
    if (has('mature') || old) box(shade, x - 1, 22, 2);
  }
  if (front) {
    ear(-12);
    ear(12);
    poly(edge, -10, 11, 10, 11, 10, 22, 8, 25, 5, 27, -5, 27, -8, 25, -10, 22);
    poly(blush, -9, 11, 9, 11, 9, 22, 7, 25, 4, 26, -4, 26, -8, 24, -9, 22);
    poly(skin, -9, 13, 8, 12, 8, 22, 5, 25, -5, 25, -9, 22);
    poly(skinLight, -8, 15, 6, 14, 6, 22, 4, 24, -6, 24, -8, 21);
    if (has('scar')) line(shade, 8, 14, 4, 23);
    eye(-5);
    eye(5);
    if (has('specs') || has('shades') || has('goggles')) box(hair0, -2, 18, 5);
  } else if (side) {
    // Forehead, projecting nose, chin and separate jaw seam.
    if (side < 0) {
      poly(edge, -11, 10, 3, 10, 4, 21, 1, 25, -3, 27, -9, 27, -12, 24, -13, 20, -11, 19);
      poly(blush, -10, 11, 2, 12, 2, 23, -4, 26, -9, 26, -11, 23, -12, 21, -10, 20);
      poly(skin, -10, 13, 1, 13, 0, 23, -5, 25, -9, 25, -11, 22, -12, 21, -10, 20);
      poly(skinLight, -10, 15, -3, 14, -3, 22, -6, 24, -10, 24, -12, 21, -10, 20);
    } else {
      poly(edge, 11, 11, -3, 11, -3, 22, 2, 26, 4, 27, 9, 27, 12, 24, 13, 20, 11, 19);
      poly(blush, 10, 12, -2, 12, -2, 22, 4, 26, 9, 26, 11, 23, 12, 21, 10, 20);
      poly(skin, 10, 14, -1, 14, 0, 23, 5, 25, 9, 25, 11, 22, 12, 21, 10, 20);
      poly(skinLight, 9, 16, 1, 14, 1, 21, 6, 24, 9, 24, 10, 21, 9, 20);
    }
    eye(8 * side);
    if (has('specs') || has('shades') || has('goggles')) box(hair0, side > 0 ? -1 : -6, 18, 7);
    if (has('scar') && side < 0) line(shade, -6, 15, -9, 22);
  } else {
    if (!long) {
      ear(-12);
      ear(12);
    }
    oval(ink, 0, 15, 12, 11);
    oval(hair0, 0, 15, 11, 10);
    oval(hair1, 0, 12, 12, 10);
    poly(
      hair,
      -12,
      12,
      -10,
      6,
      -3,
      2,
      9,
      5,
      10,
      12,
      7,
      20,
      6,
      15,
      2,
      21,
      1,
      17,
      -1,
      22,
      -4,
      17,
      -4,
      21,
      -9,
      17,
    );
  }
  if (front && has('apron')) {
    box(shade, -2, 23, 5);
    box(blush, -1, 24, 3);
    box(skinLight, -2, 23, 4);
  }
  if (front && cut === 'bun') {
    path(gleam, -7, 5, -2, 2, 5, 2, 7, 4);
    box(trim, -4, 1, 7);
    box(white, -4, 1, 2);
  }
  if (!back) {
    const mx = side * 8;
    if (has('lipstick')) box('b63840', mx - 1, 23, 3);
    if (has('stubble') || has('beard') || has('goatee')) {
      box(hair1, mx - 2, 23, 5);
      box(shade, mx, 23);
      if (has('goatee')) poly(hair, mx - 3, 25, mx + 3, 25, mx + 1, 31, mx - 1, 32);
      if (has('beard')) {
        box(hair, mx - 3, 25, 7, 3);
        box(gleam, mx - 2, 27, 3);
        if (!side) for (const i of [-1, 1]) line(hair1, i * 8, 23, i * 3, 26, 1);
      }
      if (has('stubble')) for (let x = -3; x <= 3; x += 2) box(shade, mx + x, 25);
    }
  }
  if (old) {
    if (!back) {
      oval(edge, 0, 8, 11, 8);
      oval(blush, 0, 9, 10, 8);
      oval(skin, 0, 8, 10, 7);
      oval(skinLight, -2, 7, 7, 5);
      box(white, -6, 4, 3);
      box(blush, -3, 12, 7);
    } else oval(blush, 0, 6, 10, 5);
    if (!side) {
      for (const a of [-1, 1]) box(hair, a * 11 - 1, 8, 3, 9);
    } else {
      poly(hair, -side * 3, 6, -side * 10, 5, -side * 12, 16, -side * 4, 23, 0, 17);
      ear(-side * 2);
    }
  } else {
    // Fringe designs are drawn for all four projections, including the far parting.
    if (!cropped) {
      poly(hair, -13, 10, -10, 5, -5, 2, -2, 2, -1, 1, 5, 1, 10, 5, 13, 10, 7, 12, -8, 10);
      if (cut === 'spike' || cut === 'tuft' || cut === 'sweep') {
        poly(
          ink,
          -13,
          10,
          -16,
          8,
          -11,
          6,
          -9,
          3,
          -4,
          3,
          -2,
          0,
          5,
          0,
          9,
          3,
          13,
          3,
          12,
          5,
          15,
          9,
          12,
          10,
          -8,
          8,
        );
        poly(hair, -12, 9, -14, 8, -9, 6, -8, 4, -3, 4, -1, 1, 4, 1, 10, 5, 11, 5, 13, 8, 8, 10);
        if (cut === 'spike') {
          for (let a = -9; a <= 9; a += 6) {
            poly(ink, a - 3, 7, a + 2, 0, a + 3, 7);
            poly(gleam, a - 2, 7, a + 1, 3, a + 2, 6);
          }
        }
      }
    }
    if (front) {
      if (cut === 'sweep' || cut === 'tuft' || cut === 'bob' || cut === 'pony') {
        poly(
          hair0,
          -13,
          8,
          -10,
          6,
          11,
          7,
          12,
          17,
          10,
          20,
          8,
          13,
          5,
          16,
          1,
          12,
          1,
          17,
          -3,
          14,
          -5,
          10,
          -7,
          15,
          -9,
          16,
          -10,
          20,
          -12,
          15,
        );
        poly(
          hair,
          -12,
          9,
          -4,
          4,
          7,
          5,
          11,
          12,
          10,
          16,
          8,
          10,
          6,
          14,
          0,
          9,
          0,
          15,
          -4,
          11,
          -5,
          8,
          -8,
          13,
          -10,
          15,
          -9,
          10,
          -12,
          13,
        );
        path(hair1, -6, 6, -3, 10, 0, 13);
        path(hair1, -1, 5, 5, 10, 7, 12);
        path(gleam, -4, 6, -1, 9, 3, 11);
        if (cut === 'sweep') {
          path(hair3, -8, 6, -5, 4, -3, 4);
          path(gleam, 1, 4, 7, 7, 9, 10);
          path(hair1, -11, 10, -9, 8, -8, 7);
          box(gleam, 0, 2, 4);
        }
        if (cut === 'bob') {
          box(hair1, -8, 12, 16, 2);
          box(hair0, -6, 13, 3);
          box(hair, 2, 12, 1, 2);
        }
      } else if (!cropped) {
        poly(hair1, -12, 10, -10, 15, -6, 12, -1, 9, 3, 13, 8, 15, 10, 18, 12, 10);
        poly(hair, -12, 9, -10, 13, -6, 11, -1, 8, 5, 12, 10, 14, 12, 8);
        if (cut === 'part' || long || tie) {
          path(hair0, 3, 4, 2, 9, -3, 13, -9, 15);
          path(gleam, 1, 6, -3, 10, -8, 12);
        }
        if (cut === 'spike') poly(hair, -6, 9, -3, 14, 0, 9, 4, 12, 4, 8);
      } else {
        box(hair1, -10, 9, 21, 3);
        box(hair, -9, 9, 18, 2);
      }
    } else if (side) {
      if (side < 0) {
        poly(
          hair0,
          -12,
          10,
          -10,
          14,
          -8,
          12,
          -5,
          16,
          -4,
          14,
          -2,
          20,
          1,
          17,
          5,
          18,
          6,
          24,
          10,
          22,
          13,
          12,
          6,
          7,
        );
        poly(
          hair,
          -12,
          10,
          -10,
          12,
          -8,
          10,
          -5,
          14,
          -5,
          11,
          -2,
          17,
          2,
          14,
          6,
          17,
          7,
          20,
          10,
          17,
          12,
          10,
        );
        path(hair1, -6, 7, -1, 13, 5, 16);
        path(gleam, -4, 6, 0, 10, 4, 12);
      } else {
        poly(
          hair0,
          -12,
          11,
          -10,
          21,
          -6,
          24,
          -4,
          17,
          0,
          17,
          3,
          20,
          4,
          15,
          5,
          16,
          9,
          12,
          11,
          14,
          12,
          10,
          5,
          6,
        );
        poly(hair, -12, 10, -9, 19, -6, 16, -1, 14, 2, 17, 4, 12, 5, 14, 9, 10, 11, 12, 11, 8);
        path(hair1, 9, 5, 4, 11, -4, 16);
        path(gleam, 7, 5, 2, 10, -4, 13);
      }
      if (cropped || cut === 'slick') box(hair1, side > 0 ? 1 : -10, 9, 10, 3);
      ear(-side * 2);
    } else if (!cropped) {
      for (let a = -9; a <= 8; a += 5) path(hair1, a + 3, 5, a, 10, a - 1, 14);
    }
    if (!cropped) {
      path(gleam, -13, 9, -8, 5, -2, 3, 3, 3);
      line(hair3, -10, 7, -7, 5);
      line(hair1, 2, 4, 8, 6);
      box(gleam, -4, 5, 3);
      box(gleam, 7, 8, 2);
    } else {
      box(gleam, -7, 5, 5);
      box(gleam, -9, 7, 2);
      box(gleam, -6, 8);
    }
    if (long && !side) {
      for (const s of [-1, 1]) {
        if (front) {
          const len = cut === 'long' ? 35 : 26;
          box(ink, s * 10 - 2, 16, 5, len - 15);
          box(hair1, s * 10 - 1, 16, 3, len - 16);
          box(hair, s * 10 - 1, 18, 1, len - 20);
        }
        box(hair, s * 11 - 1, 11, 3, 13);
        box(gleam, s * 11, 14, 1, 6);
      }
    }
    if (has('curl')) {
      const curls = side ? [-10, -6, -2, 2] : back ? [-11, 11] : [-10, -6, -2, 2, 6, 10];
      for (const x of curls) tuft(side ? -side * x : x, 8 + Math.round(Math.abs(x) / 3), 3);
    }
    if (has('silver') && !side) {
      path('897c74', -12, 11, -11, 13, -11, 16);
      path('746969', 11, 11, 11, 16);
    }
    if ((cut === 'bun' && !front) || (cut === 'pony' && back)) {
      const x = side ? -side * 12 : 0;
      tuft(x, back ? 11 : side ? 7 : 4, back ? 7 : 4);
      box(trim, x - 3, back ? 17 : side ? 10 : 7, 7, 2);
      if (back && cut === 'pony') {
        poly(hair0, -4, 15, 5, 15, 6, 27, -1, 35, -4, 30);
        box(hair, -2, 19, 5, 10);
      }
    }
  }
  if (front && (has('helmet') || has('police') || has('hardhat') || has('cap'))) {
    box(blush, -8, 14, 17, 3);
    box(skin, -7, 15, 15, 2);
    box(hair0, -7, 16, 5);
    box(hair0, 3, 16, 5);
  }
  if (has('pin') && ((!side && !back) || side === 1)) {
    box(trim, side ? -2 : -10, 11, 5, 2);
    box(white, side ? -2 : -10, 11);
  }
  if (has('band')) {
    box(cloth, -13, 10, 27, 4);
    box(white, -13, 11, 27);
  }
  if (has('beanie') || has('helmet') || has('police') || has('hardhat') || has('cap')) {
    const colors = ramp(has('hardhat') || has('cap') ? trim : cloth);
    oval(ink, 0, 8, 14, 8);
    oval(colors[2], 0, 9, 13, 8);
    poly(colors[1], 5, 2, 10, 4, 13, 8, 13, 12, 7, 11);
    path(colors[3], -12, 8, -8, 4, -3, 2, 2, 2);
    box(colors[4], -9, 5, 4);
    box(ink, -14, 10, 29, 4);
    box(colors[1], -13, 10, 27, 3);
    if (has('helmet') || has('hardhat')) {
      box(colors[3], -13, 10, 26);
      box(white, -12, 11, 23);
      box(colors[3], -2, 2, 3, 7);
    }
    if (has('beanie')) {
      for (let x = -12; x <= 12; x += 3) box(colors[3], x, 10, 1, 3);
    } else if (!back) {
      const x = side ? (side > 0 ? 4 : -17) : -10;
      box(ink, x, 12, side ? 14 : 21, 2);
      box(colors[1], x + 1, 12, side ? 12 : 19);
      if (has('police')) {
        oval(gold, side * 9, 8, 2, 2);
        box(white, side * 9, 7);
      }
    }
  }
  // One-pixel outer keyline. Interior seams retain local colour.
  const outside = [];
  grid.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v && ![ink, hair0, edge].includes(v))
        for (const [a, b] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (grid[y + b]?.[x + a] === null) outside.push([x + a, y + b]);
    }),
  );
  for (const [x, y] of outside) grid[y][x] = ink;
  return grid;
}
function portrait(id, face) {
  const tile = cast[id].split(' ').at(-1);
  return Array.from({ length: 40 }, (_, y) =>
    Array.from({ length: 40 }, (_, x) => {
      const value = face[y - 3]?.[x + 4];
      if (value) return value;
      const t = Math.max(0, 1 - Math.hypot(x - 11, y - 8) / 36);
      return mix(tile, 'ffe3a6', Math.floor(t * 5) * 0.075);
    }),
  );
}
for (const id of Object.keys(cast)) {
  const npc = roster.find((n) => n.id === id);
  const folder = id === 'hero' ? 'hero' : npc ? 'npcs' : 'walkers';
  const path = 'public/assets/sprites/' + folder + '/';
  for (const dir of ['front', 'back', 'left', 'right']) {
    const strip = Array.from({ length: 9 }, (_, i) => pose(id, dir, i));
    png(
      path + '4dir/' + id + '_' + dir + '.png',
      strip[0].map((_, y) => strip.flatMap((g) => g[y])),
    );
    if (dir === 'front') {
      png(path + id + '.png', strip[0]);
      if (npc) {
        const avatar = portrait(id, strip[0]);
        // customer and reporter use historical keys in npcs.json.
        const keys = new Set([npc.portraitKey, 'portraits/npcs/' + id]);
        for (const key of keys) png('public/assets/' + key + '.png', avatar);
      }
    }
  }
}
