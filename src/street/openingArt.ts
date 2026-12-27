import type { OpeningShot } from './introStory';

// White gouache on black. Coordinates are in the camera's 900 × 440 aperture.
// Keep each drawing static: the camera, not the lines, moves between keys.
const dark = '#080807';
const chalk = '#f6edd8';
const repeat = (n: number, draw: (i: number) => string) => Array.from({ length: n }, (_, i) => draw(i)).join('');
const line = (d: string, opacity = 1, fill = 'none') => `<path d="${d}" opacity="${opacity}" fill="${fill}"/>`;
const group = (x: number, y: number, s: number, art: string) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${art}</g>`;
const ring = (x: number, y: number, r: number, fill = dark) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const label = (x: number, y: number, size: number, text: string) =>
  `<text x="${x}" y="${y}" font-family="KaiTi,serif" font-size="${size}" text-anchor="middle" stroke="none" fill="${chalk}">${text}</text>`;
const hatch = (x: number, y: number, n: number, len: number, gap = 6) =>
  repeat(n, i => line(`M${x + i * gap} ${y}l${-len * .6} ${len}`, .32));
const ground = line('M28 365l165 -4 39 2 281 -3 170 3 144 -3 M94 384h82m41 0h12m301 -3h118m-38 14h79m16 0h24M305 405h51', .53);
const distant = `<g opacity=".36">${repeat(13, i => {
  const x = i * 72, y = 142 + (i * 73 % 127);
  return line(`M${x} 324V${y}h8v-5h48v5h4v${324-y} M${x+7} ${y+4}h46m-37 -10v-18m-11 6h22`) +
    repeat(3, j => line(`M${x+9+j*15} ${y+17}h7v12h-7z`,.56,(i+j)%3 ? dark : chalk));
})}${line('M0 30Q230 204 513 80T930 70M0 38Q270 220 521 88T930 88')}</g>`;
const boy = line('M-20 -12l2 -63 6 -12 27 1 6 9 -2 25 -3 41 -13 1 -4 -43 -5 44Z M-19 -12l-7 6 1 5h21l-1 -10 M4 -9v8h24l-1 -4 -11 -6',1,dark)
  + line('M-15 -149l-14 12 -7 50 7 7 4 -3 2 12 42 -1 2 -12 9 -3 -3 -44 -12 -17Z',1,dark)
  + line('M-26 -84l2 -33m43 33l2 -30m-43 34l22 3 18 -3M-13 -48l5 -14m18 12l6 -10M-32 -96l6 2M22 -94l8 -2')
  + line('M-16 -147l-7 -21 5 -1 -4 -6 10 -5 -2 -5 14 1 8 -3 14 12 -4 1 2 12 -6 2 -3 15Z',1,dark)
  + line('M-16 -142l-1 -7 32 -1 1 8 -15 4Z M-16 -165l6 -9m-1 11l10 -13m2 9l5 -7')
  + line('M-24 -91l2 -34q2 -12 22 -12t21 12l-2 34q-20 8 -43 0Z',1,dark)
  + line('M-14 -95l-1 -16q13 -5 26 0v16zM-21 -119q21 -7 40 1M-3 -108h6v4h-6zM-24 -130l-1 -8m43 4l-1 -7')
  + hatch(-11,-128,4,6);
const lamp = line('M-6 0l4 -283q1 -23 20 -23h53v6h-54q-11 1 -10 21l4 279zM13 -270l31 -30M55 -302q22 -27 46 0z',1,dark)
  + line('M62 -299h32l-7 5h-18z',1,chalk)
  + line('M63 -292L-85 0H237L95 -292',.062,chalk);
const steam = repeat(3, i => line(`M${i*16} ${i%2*-14}c15 -25 -25 -27 -3 -59s-6 -37 6 -62`,.7-i*.16));
const hills = line('M0 180l78 -28 8 3 43 -16 62 22 45 -5 36 10 78 -16 99 33 66 -10 82 10 24 -10 89 -33 41 11 82 -42 85 19')
  + line('M0 236l144 -39 80 6 140 -17 109 27 99 5 108 -22 112 -32 108 12 M0 252l120 -13 167 8 134 -16 188 1 178 -26 160 3',.55)
  + repeat(55, i => ring(15+i*16,20+(i*79)%105,i%6 ? .36 : 1.12,chalk));
const depart = hills + line('M74 452Q164 333 570 270Q784 233 670 226M742 457Q475 347 651 281Q797 229 689 226')
  + hatch(142,351,24,38) + hatch(601,310,17,14)
  + repeat(4, i => group(717-i*19,331-i*18,1-i*.13,line('M0 0v-64m-10 10h26M2 -53q24 6 46 -2')) )
  + group(291,341,1,lamp) + line('M354 346l-155 98h68l107 -98',.26,chalk)
  + group(367,347,.74,boy)
  + '<g fill="#e65c45" stroke="none"><circle cx="699" cy="224" r="3"/><circle cx="717" cy="224" r="3"/></g>'
  + line('M98 312l-19 -39 30 29 -3 -39 14 42 25 -15M670 360l18 -18 -8 21 33 -25 -11 23M321 352h106m-40 5h60',.7);

const bus = line('M0 -34l7 -126q1 -16 18 -16l286 -3q23 0 27 15l21 92 -3 41 -28 2h-311z',1,dark)
  + repeat(5,i=>line(`M${19+i*52} -159h47v65h-48z m4 16h41`))
  + line('M283 -159h38l17 65h-55zM3 -76h352M4 -70h350M8 -48h19v9h-20M335 -52h18v11h-18zM140 -167h43')
  + repeat(2,i=>ring(67+213*i,-31,29)+ring(67+213*i,-31,16)+ring(67+213*i,-31,5,chalk))
  + label(161,-41,17,'东 桥 客 运') + hatch(185,-135,6,31);
const arrive = distant + ground + group(504,332,.99,bus)
  + line('M466 311q-23 -8 -34 1m38 7l-57 3m68 4h-14',.55)
  + line('M178 361V46h115v316h-7V199H186v162z',1,dark)
  + line('M185 54h100v137H185zM184 102h101M196 111v69M212 111v69M226 111v69M260 111v69M273 111v69')
  + label(235,90,30,'东 桥') + label(243,130,12,'客') + label(243,147,12,'运') + label(243,164,12,'站')
  + group(360,365,1.2,boy) + line('M411 358l-1 -60h71v60zM433 297v-11h22v11M420 298v60m49 0v-60M410 319h70',1,dark)
  + ring(420,361,3)+ring(472,361,3)+hatch(386,369,16,10);
const pockets = `<g opacity=".59">${distant}</g>`
  + line('M50 384L170 259l96 -23q60 -2 123 -31l91 -63q59 -13 21 33l-45 39 173 -45q55 -7 37 21l-20 12q53 -12 38 19l-22 15q42 -5 21 24l-45 27q42 -4 16 22l-137 57 -163 18 -140 77Z',1,dark)
  + line('M495 248q104 -26 151 -46M524 271l138 -35M516 316l122 -29M464 214q-46 20 -68 65M369 340q53 -18 86 -12M325 273l44 -33M167 260q96 40 126 159l-48 39 -175 -78Z',1,dark)
  + line('M154 274q85 32 124 153M123 299q95 31 123 149M426 203q31 -5 48 -27M598 197l45 -13M641 221l26 -9M618 264l32 -12')
  + hatch(165,319,7,49)
  + '<g transform="rotate(-17 428 280)">'+line('M318 200l177 -18 18 101 -181 22zM305 195h188v96H305z',1,dark)+line('M314 202h171v81H314zM324 219h44m-44 12h23M335 264h71m-71 8h40')+ring(441,240,32)+label(441,254,42,'伍')+'</g>'
  + repeat(3,i=>group(432+56*i,301-(i===1?19:0),i===1?1:.82,ring(0,0,26)+ring(0,0,22)+label(1,10,29,'1')))
  + repeat(3,i=>line(`M${635+i*15} ${93+i*10}q88 1 127 -36`,.45));

const shop = (title:string) => distant + ground +
  line('M116 358V60h660v298z',1,dark) + line('M96 36h698v60H96zM100 43h688v46H100zM134 97v248h619V97M410 100v245M430 100v245M110 351h672l20 18H94z',1,dark)
  + label(446,79,35,title) + hatch(142,52,11,27)+hatch(696,52,10,27);
const blooms = repeat(8,i=>{
  const x = 47 + 12*i, y = 36+(i*37)%43;
  return line(`M90 130L${x} ${y}q-14 21 3 35M${x} ${y+15}q25 -19 9 4Z`,.85)+
    repeat(6,j=>ring(x+Math.cos(j*1.047)*8,y+Math.sin(j*1.047)*8,6))+ring(x,y,5,chalk);
}) + line('M42 104h98l-12 81H55zM40 101h102v8H40z',1,dark)
  + line('M58 112l7 65M65 114l6 50M132 110q-40 73 -82 0',.65);
const vendor = line('M-77 0l7 -91 35 -18 27 -8 18 9 46 24 11 84z',1,dark)
  + line('M-32 -157l-3 22 8 20 24 9 18 -15 3 -31 -14 -18z',1,dark)
  + line('M-35 -133l-12 -21 9 -13 3 -8 21 -3 17 6 12 4 7 21 -22 -7 -19 12 -6 -4 -3 16z',1,dark)
  + line('M-14 -136l6 1m10 -1h7M0 -135l-3 9h5M-8 -119l10 1M-38 -103l4 30 46 6 8 -35M-39 -102l-12 102M14 -101l20 100M-36 -91l19 9 21 -10M-45 -55l66 8')+hatch(-31,-166,4,10);
const florist = shop('南 风 花 房') + repeat(8,i=>line(`M137 ${104+i*10}h612`,.7)) + line('M135 179h616v7H135z')
  + group(565,345,1.12,vendor) + line('M501 245l-36 -42 50 -39 15 -4 24 12 2 8 -34 2 -24 24 23 24',1,dark)
  + line('M606 247l42 52 -27 24 -41 -42M466 204l28 9M502 182l12 11')
  + group(131,183,.94,blooms)+group(299,155,1.11,blooms)+group(236,251,.7,blooms)+group(656,212,.85,blooms)
  + repeat(7,i=>ring(363+i*27,375+i*19%36,i%3+1,chalk));
const cafe = shop('山 茶 咖 啡')+line('M150 112h242v199H150zM146 209h246M152 268h236M449 119h284v207H449zM466 130v169M704 130v169')
  + repeat(6,i=>line(`M${166+i*37} 207v-41h28v41zm0 -42v-6h28v6`,1,dark)+label(180+i*37,191,11,'豆'))
  + group(591,316,.97,vendor) + line('M527 236l-21 45 79 14 5 -13 -54 -17 15 -32M609 245l55 53h-39l-38 -36',1,dark)
  + line('M119 295h646v19H119zM243 221h68v74h-68zM260 220l-25 -80h85l-28 80zM238 154h75M251 241h52M253 256h48',1,dark)
  + line('M356 254h72q0 39 -36 39t-36 -39M427 260q46 -8 -8 21M336 292h110',1,dark)
  + group(374,243,.85,steam)+hatch(670,130,6,63)+hatch(218,216,3,39)
  + line('M485 99v49l-27 24h54l-26 -24',1,chalk);
const stall = distant + ground + group(149,365,1.07,lamp) + group(540,275,1.08,vendor)
  + line('M312 272h389v69H312zM305 263h403v11H305zM323 262V95h8v167M678 263V95h8v168M286 102l33 -57h361l38 57Z',1,dark)
  + repeat(12,i=>line(`M${289+i*35} 102q16 26 35 0l${27-5*i} -55`))
  + ring(360,346,30)+ring(360,346,21)+ring(651,346,30)+ring(651,346,21)
  + label(506,320,31,'夜 宵 · 热 串') + line('M470 263h-90l-20 -31h137zM362 234l-39 -7M488 219l-24 14 40 4 23 -13',1,dark)
  + repeat(5,i=>line(`M${401+i*10} 247l75 -46m-51 31l12 -7`))
  + group(398,228,.91,steam)+group(385,210,.53,steam)+hatch(562,248,9,14)
  + group(796,340,.66,vendor)+line('M754 339l-38 -10 -9 43h-17l2 8h33l11 -33 39 19 31 -9M745 275h41l-11 16h-24z',1,dark)+group(755,275,.32,steam);
const liu = distant+ground+line('M121 359V51h577v308zM94 65l29 -36h576l30 36zM142 83h327v231H142zM483 83h194v231H483zM100 312h627v22H100z',1,dark)
  + ring(578,175,71)+ring(578,175,65)
  + repeat(12,i=>`<path transform="rotate(${30*i} 578 175)" d="M578 114v9"/>`)
  + line('M578 128v47l-16 35M570 181l14 -14')+ring(578,175,4,chalk)
  + label(578,286,20,'东 桥 · 值 班 室')+group(308,311,1.15,vendor)
  + line('M249 133q30 -52 86 -7l26 4 -16 7 -95 5zM265 114l56 -2',1,dark)
  + line('M231 252l-8 35 104 12 5 -23 -82 -14M332 239h61v62h-61zM393 246q43 12 0 43',1,dark)
  + label(363,278,22,'勤')+group(348,227,.53,steam)+hatch(199,102,5,61)+hatch(427,102,4,47);

const frames: Record<OpeningShot['id'], string> = {depart, arrive, pockets, florist, cafe, night_stall:stall, liu, landing:''};
export function openingArt(id: OpeningShot['id']) {
  return frames[id] ? `<svg viewBox="0 0 900 440" fill="none" stroke="${chalk}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${frames[id]}</svg>` : '';
}
