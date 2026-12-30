import { rect } from './roomPrimitives';

// Silhouettes are part of the furniture layer. They have no NPC id, target or nameplate.
// Compile horizontal pixel runs once, not on each frame.
const ink: Record<string, string> = {
  x: '#302d36',
  h: '#50404a',
  l: '#806154',
  s: '#e39c6c',
  f: '#ffca92',
  w: '#fffaf0',
  c: '#b8d6dc',
  t: '#568f9f',
  b: '#28495f',
  n: '#1f3144',
  y: '#ffca54',
  o: '#bc672c',
  r: '#b94d3d',
  g: '#748394',
  a: '#9eafbb',
};

function figure(rows: string[], scale: number) {
  const runs = rows.flatMap((row, y) =>
    Array.from(row.matchAll(/(.)\1*/g))
      .filter((m) => m[1] !== '.')
      .map((m) => [m.index! * scale, y * scale, m[0].length * scale, ink[m[1]]] as const),
  );
  return (u: number, v: number) => {
    for (const [x, y, w, color] of runs) rect(u + x, v + y, w, scale, color);
  };
}

export const triageNurse = figure(
  [
    '...xxxxxxxxx...',
    '..xwwwwrwwwwx..',
    '..xwwwrrrwwwx..',
    '..xcwwwrwwwcx..',
    '.xhhhhxxxxhhxx.',
    '.xhhxxffffxxx..',
    '.xhxsfffxfffx..',
    '.xxfsfffxfffx..',
    '..xxswwwwwwwx..',
    '...xxccccccx...',
    '...xtxsssxtx...',
    '..xtttxwxtttx..',
    '.xtccttxttwctx.',
    '.xtttttxttwctx.',
    '.xbbtttxttttbx.',
    '..xffbbxtbbsfx.',
    '...xxxtxttxxx..',
  ],
  2.65,
);

export const reader = figure(
  [
    '....xxxxxxx.....',
    '...xaaaaaggx....',
    '..xagggggggxx...',
    '..xgggxxfffsx...',
    '..xggxffxxxxxx..',
    '..xgsfffxwfxsx..',
    '...xgssfxxxxs...',
    '....xxsffffx....',
    '...xrrxxssx.....',
    '..xrrroooxbx....',
    '.xlhhrrrxhhx....',
    '.xllhhrxhhhx....',
    '.xlhhhhxhhx.wwwx',
    '.xllhhbbxxwwccx.',
    '.xhlllhhffwctx..',
    '..xhhhhhsfwwx...',
    '..xbbbbbbbbbx...',
    '..xnnnnnbbbbx...',
    '...xxxxnbxnbx...',
    '......xnbxnbx...',
    '......xnnxnnxx..',
    '......xhhxxhhxx.',
    '......xxxx.xxxx.',
  ],
  2.5,
);

// Display-only positions, in the same floor coordinates as the regular cast.
export const unloadingStaff = { sprite: 'commuter_teal', x: 26, y: 26, facing: 'left' } as const;
export const assemblyStaff = { sprite: 'student_amber', x: 38, y: 22, facing: 'down' } as const;
