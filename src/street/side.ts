import { registerStreetController, type StreetWorldSnapshot, type StreetShopId } from './streetBridge';
import {
  DONGQIAO_SHOP_PROFILES as profiles,
  periodFromClockMinutes,
  PERIOD_CLOCK_MINUTES,
} from '../engine/streetSession';
import { shops, stepSide, lines } from './sideState';
import { streetPose } from './heroFrames';
import { preloadPoses } from './paperAtlas';
import type { Facing } from '../engine/streetMotion';
import { NPC_SCHEDULE_MAP } from '../engine/worldClock';
import { advanceWander, skyAt, type SkyState } from '../engine/cityClock';
import { scaleSide, streetView, trafficX } from './sideState';
import { drawCar, drawRider, SEDAN, VAN, EBIKE, VEHICLE_DEPTH } from '../streetVehicles';
function asset(path: string) {
  const image = new Image();
  image.src = './assets/' + path + '.png';
  return image;
}
export function startSide(c: HTMLCanvasElement, initial: number) {
  const g = c.getContext('2d')!,
    front = asset('street/front'),
    props = asset('street/props'),
    cafe = asset('street/cafe'),
    paving = asset('street/paving'),
    bike = asset('sprites/vehicles/ebike'),
    hero = asset('sprites/hero/hero');
  const ids = ['station_master_liu', 'teacher_he', 'old_classmate', 'auntie_wang', 'street_customer'];
  const locals = ids.map((id) => asset('sprites/npcs/' + id));
  const names = ['刘站长', '何老师', '大宇', '王婶', '顾客'];
  const walkers = ['elder', 'student_amber', 'office_lady', 'commuter_teal', 'auntie', 'student'].map(
    (id) => asset('sprites/walkers/' + id),
  );
  for (const im of [hero, ...locals, ...walkers]) void Promise.allSettled(preloadPoses(im));
  const keys = new Set<string>(),
    history: string[] = [];
  let x = 0,
    cam = 0,
    time = 0,
    minute = initial,
    rain = false,
    locked = false,
    clockPaused = false,
    room: StreetShopId | undefined,
    pin: StreetShopId | undefined;
  let facing: Facing = 'down',
    stride = 0,
    fade = 0,
    transition: (() => void) | undefined;
  let dialogue: string[] = [],
    speaker = '',
    speechX = 0;
  const listeners = new Set<(s: StreetWorldSnapshot) => void>(),
    actions = new Set<(s: StreetWorldSnapshot) => void>();
  const nearest = () => shops.find((s) => (room ? s.id === room : Math.abs(x - s.x) < 155));
  function snapshot(): StreetWorldSnapshot {
    const n = nearest(),
      exit = !!room && x < -240;
    return {
      x,
      y: 0,
      inside: !!room,
      room,
      minute: Math.floor(minute),
      period: periodFromClockMinutes(minute),
      rain,
      canEnterCafe: !room && n?.id === 'camellia_cafe',
      canExitCafe: exit,
      nearCafeBar: room === 'camellia_cafe' && Math.abs(x) < 170,
      nearestShopId: n?.id ?? null,
      nearestShopName: n?.name ?? null,
    };
  }
  function emit() {
    const s = snapshot();
    listeners.forEach((f) => f(s));
  }
  // Map the existing daily destinations onto this single test block.
  function route(i: number) {
    const phase = (['dawn', 'day', 'dusk', 'night'] as const)[periodFromClockMinutes(minute)];
    const schedule = NPC_SCHEDULE_MAP[ids[i]][phase];
    const destination = schedule.business ?? schedule.living;
    const west =
      destination === 'night_market' || destination === 'bar' || destination === 'training_center';
    const t = (time + i * 7) % 19;
    const progress = Math.max(0, Math.min(1, Math.min((t - 5) / 2, (15 - t) / 2)));
    const walking = (t > 5 && t < 7) || (t > 13 && t < 15);
    const direction = (west ? -1 : 1) * (t < 10 ? 1 : -1);
    return { pos: shops[i].x + (west ? -1 : 1) * (245 + progress * 138), walking, direction, progress };
  }
  function local(i: number) {
    return room ? 205 : route(i).pos;
  }
  function nearby() {
    return shops.findIndex((s, i) => (!room || s.id === room) && Math.abs(local(i) - x) < 113);
  }
  function advance() {
    dialogue.shift();
    if (dialogue.length) history.unshift(speaker + '　' + dialogue[0]);
    history.splice(80);
  }
  function cross(fn: () => void) {
    keys.clear();
    transition = fn;
    fade = 0.54;
    facing = room ? 'down' : 'up';
  }
  function interact() {
    if (locked || fade > 0) return;
    stride = 0;
    if (dialogue.length) {
      advance();
      return;
    }
    const i = nearby();
    if (i >= 0) {
      keys.clear();
      speaker = names[i];
      speechX = local(i);
      facing = x < speechX ? 'right' : 'left';
      dialogue = ['', ...lines(profiles[shops[i].id].keeperNote)];
      advance();
      return;
    }
    if (room) {
      if (room === 'camellia_cafe' && x > 320) {
        speaker = '取餐架';
        speechX = 412;
        dialogue = ['', '外卖请到左边第二家南风花房接单'];
        advance();
        return;
      }
      if (x < -240) {
        const door = shops.find((s) => s.id === room)!;
        cross(() => {
          x = cam = door.x;
          room = undefined;
          facing = 'down';
        });
      } else if (Math.abs(x) < 180) actions.forEach((f) => f(snapshot()));
      return;
    }
    const n = nearest();
    if (n)
      cross(() => {
        room = n.id;
        x = -295;
        cam = 0;
        facing = 'right';
      });
  }
  function reset() {
    room = undefined;
    cam = x = stride = fade = 0;
    transition = undefined;
    keys.clear();
    dialogue = [];
    facing = 'down';
    emit();
  }
  const setTime = (t: number) => {
    minute = ((t % 1440) + 1440) % 1440;
    emit();
  };
  registerStreetController({
    setTime,
    setClockPaused: (paused) => {
      clockPaused = paused;
    },
    side: {
      interact,
      setTime,
      travel: (id) => {
        cross(() => {
          room = undefined;
          dialogue = [];
          cam = x = shops.find((s) => s.id === id)!.x;
          facing = 'down';
          stride = 0;
        });
      },
      restart: () => {
        history.length = 0;
        reset();
      },
      talking: () => !!dialogue.length || fade > 0,
      history,
    },
    markShop: (id) => (pin = id),
    getSnapshot: snapshot,
    setInputLocked: (v) => {
      locked = v;
      keys.clear();
    },
    setMenuMode: () => {},
    setHudDelegated: () => {},
    setPeriod: (p) => {
      if (periodFromClockMinutes(minute) !== p) minute = PERIOD_CLOCK_MINUTES[p];
      emit();
    },
    setRain: (v) => {
      rain = v;
      emit();
    },
    toggleInsideCafe: () => {
      interact();
      return true;
    },
    onInteract: (f) => {
      actions.add(f);
      return () => actions.delete(f);
    },
    onStateChange: (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
  });
  function resize() {
    c.width = innerWidth;
    c.height = innerHeight;
  }
  resize();
  addEventListener('resize', resize);
  addEventListener('keydown', (e) => {
    if (locked || e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key.toLowerCase();
    if (dialogue.length) {
      if ([' ', 'e', 'enter', 'escape'].includes(k)) {
        e.preventDefault();
        if (k === 'escape') dialogue = [];
        else advance();
      }
      return;
    }
    if (e.repeat || fade > 0) return;
    if (k === 'e') interact();
    else keys.add(k);
    if (location.search.includes('perf') && e.shiftKey) {
      e.preventDefault();
      if (/^Digit[1-4]$/.test(e.code)) minute = PERIOD_CLOCK_MINUTES[+e.code.slice(-1) - 1];
      if (k === 'r') rain = !rain;
      emit();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());
  c.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  };
  function glow(x: number, y: number, r: number, col: string) {
    const color = g.createRadialGradient(x, y, 0, x, y, r);
    color.addColorStop(0, col);
    color.addColorStop(1, '#ff9c3700');
    g.fillStyle = color;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function label(t: string, x: number, y: number, size: number, col: string, font = 'Microsoft YaHei') {
    g.fillStyle = col;
    g.font = 'bold ' + size + 'px ' + font;
    g.textAlign = 'center';
    g.fillText(t, x, y);
  }
  function prop(i: number, x: number, y: number, w: number) {
    if (!props.naturalWidth) return;
    const a = [0, 165, 321, 0, 161, 326][i],
      b = i < 3 ? 0 : 170;
    const h = w * (i < 3 ? 1.07 : 0.93);
    g.drawImage(
      props,
      (a * props.width) / 480,
      (b * props.width) / 480,
      (151 * props.width) / 480,
      ((i < 3 ? 167 : 145) * props.width) / 480,
      x - w / 2,
      y - h,
      w,
      h,
    );
  }
  function figure(
    im: HTMLImageElement,
    x: number,
    y: number,
    dir: Facing,
    dist: number,
    moving: boolean,
    height = 244,
  ) {
    if (!im.naturalWidth) return;
    const { frame } = streetPose(im, dir, dist, moving);
    g.fillStyle = '#140e19a3';
    g.beginPath();
    g.ellipse(x, y, 64, 10, 0, 0, Math.PI * 2);
    g.fill();
    g.imageSmoothingEnabled = false;
    g.drawImage(frame, Math.round(x - height / 3), y - height, (height * 2) / 3, height);
    g.imageSmoothingEnabled = true;
    if (!room && rain) {
      rect(x + 25, y - 251, 4, 172, '#433936');
      g.fillStyle = im === hero ? '#b64535' : '#344663';
      g.beginPath();
      g.ellipse(x, y - height + 4, 113, 55, 0, Math.PI, Math.PI * 2);
      g.fill();
    }
  }

  function facade(i: number, u: number) {
    const idx = [2, 0, 1, 2, 0][i];
    if (front.naturalWidth)
      g.drawImage(
        front,
        (idx * front.width) / 3,
        0,
        front.width / 3,
        front.height,
        u - 450,
        -658,
        900,
        1240,
      );
    if (i === 0 || i === 4) {
      rect(u - 408, 52, 816, 145, i ? '#285249' : '#772f48');
      rect(u - 395, 61, 790, 2, '#d4b784');
      label(shops[i].name.split('').join('  '), u, 158, 74, '#ffdfa7', 'SimSun');
    }
    if (i === 0) {
      prop(2, u - 274, 599, 269);
      prop(2, u + 283, 605, 274);
    }
    if (i === 4) prop(1, u + 253, 593, 300);
  }
  let width = 1440;
  function street(sky: SkyState) {
    rect(-6200, streetView.top, 12400, streetView.height, '#5a5551');
    if (paving.naturalWidth) for (let j = -7; j < 7; j++) g.drawImage(paving, j * 630, 578, 630, 192);
    for (let i = -4; i <= 8; i++) facade((i + 5) % 5, (i - 2) * 900);
    for (let i = -3; i <= 2; i++) {
      const a = i * 900 + 450;
      prop(0, a, 616, 360);
      prop(3, a, 661, 245);
    }
    rect(-6200, 739, 12400, 560, '#49484e');
    rect(-6200, 740, 12400, 15, '#908679');
    rect(-6200, 743, 12400, 3, '#ded1aa');
    rect(-6200, 756, 12400, 10, '#242329');
    for (let j = -23; j <= 23; j++) {
      const u = j * 250;
      if (Math.abs(u - cam) > width / 2 + 300) continue;
      rect(u, 1006, 130, 6, '#ddc18e');
      rect(u, 1017, 130, 3, '#d2af72');
      rect(u, 781, 248, 5, '#d9d5bf');
      rect(u, 1250, 248, 5, '#ded6be');
      rect(u, 741, 3, 15, '#5a5447');
      for (let k = 0; k < 96; k++)
        rect(
          u + ((k * 79) % 250),
          770 + ((k * 151) % 481),
          2 + (k % 18),
          2,
          k % 2 ? '#f0dec512' : '#231e282f',
        );
      if (j % 4 === 0) for (let k = 0; k < 12; k++) rect(u + 10 * k, 766, 6, 10, '#171b22');
    }
    rect(-6200, 1268, 12400, 25, '#28252b');
    if (sky.ambientAlpha > 0.004 || sky.lightAlpha > 0.02 || rain) {
      g.save();
      g.globalAlpha = Math.max(rain ? 0.28 : 0, Math.min(1, sky.ambientAlpha * 0.72));
      rect(-6200, streetView.top, 12400, streetView.height, sky.tint);
      g.restore();
    }
    if (sky.lightAlpha > 0.02 || rain) {
      g.save();
      g.globalAlpha = Math.max(rain ? 0.35 : 0, sky.lightAlpha);
      for (let i = -2; i <= 2; i++) {
        const u = i * 900;
        g.save();
        if (sky.night > 0.3) {
          // Retain the glass and sign detail under the cooler street tint.
          g.save();
          g.beginPath();
          g.rect(u - 365, 62, 730, 128);
          g.rect(u - 337, 300, 674, 253);
          g.clip();
          g.globalAlpha *= 0.66 * sky.night;
          facade(i + 2, u);
          g.restore();
        }
        g.globalCompositeOperation = 'screen';
        for (const a of [-232, 0, 232]) {
          glow(u + a, 398, 154, '#ff9c424a');
          glow(u + a, 286, 53, '#ffe07093');
        }
        glow(u, 124, 246, '#ff892f34');
        g.translate(u, 594);
        g.scale(1, 0.3);
        glow(0, 0, 334, '#ffaf5685');
        g.restore();
      }
      g.restore();
    }
    for (let i = 0; i < 5; i++) {
      const { pos, walking, direction, progress } = route(i);
      if (Math.abs(pos - cam) < width / 2 + 120)
        figure(
          locals[i],
          pos,
          615,
          walking ? (direction > 0 ? 'right' : 'left') : 'down',
          (progress * 138 * 36) / 230,
          walking,
          230,
        );
    }
    for (let i = 0; i < walkers.length; i++) {
      const d = i % 2 ? 1 : -1,
        speed = 72 + i * 9,
        dist = time * speed;
      const u =
        ((dist * d + [1980, 3110, 1370, 4150, 560, 4800][i] + 5100 * (1 + Math.floor(dist / 5100))) %
          5100) -
        2550;
      if (Math.abs(u - cam) < width / 2 + 140)
        figure(walkers[i], u, 647, d > 0 ? 'right' : 'left', (dist * 36) / 230, true, 230);
    }
  }
  function interior() {
    const u = shops.findIndex((s) => s.id === room);
    rect(-2100, 0, 4200, 900, '#261d20');
    const wood = ['#4b4433', '#56352a', '#654230', '#68382a', '#394441'][u];
    if (cafe.naturalWidth) {
      g.drawImage(cafe, 0, 0, cafe.width, cafe.height * 0.5, -780, 0, 1560, 470);
      g.drawImage(cafe, 0, cafe.height * 0.5, cafe.width, cafe.height * 0.5, -780, 425, 1560, 175);
      if (u !== 2) {
        rect(-770, 0, 1530, 440, wood);
        for (let j = -750; j < 760; j += 500)
          g.drawImage(
            cafe,
            0,
            cafe.height * 0.5,
            cafe.width * 0.54,
            cafe.height * 0.5,
            j,
            145,
            500,
            320,
          );
        if (u === 3 || u === 4) {
          for (let j = -2; j <= 2; j++) {
            if (front.naturalWidth)
              g.drawImage(
                front,
                u === 3 ? front.width * 0.692 : front.width * 0.048,
                front.height * 0.743,
                front.width * 0.08,
                front.height * 0.169,
                j * 307 - 153,
                153,
                308,
                335,
              );
            rect(j * 307 - 154, 153, 12, 337, '#472417');
          }
        }
        if (u === 0) for (let j = -550; j < 810; j += 240) prop(2, j, 542, 296);
        label(profiles[room!].name.split('').join('  '), 0, 106, 64, '#ffe5b1', 'SimSun');
      }
    }
    for (let j = 0; j < 12; j++) {
      rect(-2000, 599 + j * 29, 4000, 29, j % 2 ? '#78523d' : '#825b42');
      rect(-2000, 599 + j * 29, 4000, 3, '#402e28');
    }
    rect(-498, 220, 187, 380, '#301f1a');
    rect(-483, 232, 157, 360, '#6e4933');
    rect(-468, 253, 128, 205, '#273237');
    label('出 口', -403, 365, 28, '#efd6a6');
    // Service counter, lit trim, panelled front and shop-specific stock.
    rect(-209, 463, 387, 144, '#331f19');
    rect(-197, 473, 362, 127, wood);
    for (let k = -189; k < 164; k += 26) {
      rect(k, 475, 3, 118, '#30191a88');
      rect(k + 3, 475, 1, 118, '#e5be804d');
    }
    rect(-221, 449, 413, 27, '#4b3023');
    rect(-222, 449, 415, 6, '#eec38d');
    label(
      ['花 束 委 托', '阅 读 角', '取 餐 处', '今 日 现 烤', '收 银 台'][u],
      -16,
      550,
      28,
      '#ffdda1',
    );
    if (u === 2 || u === 1) prop(5, -22, 470, 166);
    if (u === 3)
      for (const k of [-100, 10, 100]) {
        g.fillStyle = '#c27a36';
        g.beginPath();
        g.ellipse(k, 430, 47, 23, 0, 0, Math.PI * 2);
        g.fill();
        for (let j = -1; j < 2; j++) rect(k + j * 17, 414, 5, 22, '#ffc776');
      }
    if (u === 4)
      for (let k = -8; k < 9; k++) {
        rect(k * 20, 406, 17, 43, k % 2 ? '#7f3031' : '#4c6950');
        rect(k * 20 + 3, 394, 10, 13, '#cca376');
        rect(k * 20, 416, 17, 16, '#f1d49f');
      }
    if (u === 0) prop(2, -29, 463, 171);
    prop(u < 2 ? 3 : u === 2 ? 4 : 1, 505, 651, 326);
    prop(2, -586, 641, 235);
    for (const a of [-530, 0, 510]) glow(a, 120, 356, '#ffbb5c59');
    if (u === 2) {
      rect(346, 450, 166, 120, '#43271d');
      for (const y of [454, 510]) {
        for (const a of [365, 416, 461]) {
          rect(a, y + 10, 35, 29, '#cd9257');
          rect(a + 6, y + 16, 19, 10, '#f5deb2');
        }
        rect(341, y + 40, 176, 7, '#926440');
      }
      label('取 餐 架', 427, 443, 22, '#ffdc8a');
    }
    figure(locals[u], 205, 635, 'down', 0, false);
  }
  function draw() {
    const height = room ? 900 : streetView.height,
      top = room ? 0 : streetView.top;
    const scale = c.height / height;
    width = c.width / scale;
    g.setTransform(scale, 0, 0, scale, c.width / 2 - Math.round(cam * scale), -top * scale);
    const sky = skyAt(minute);
    const night = sky.lightAlpha > 0.5;
    if (room) interior();
    else street(sky);
    figure(hero, x, 700, facing, stride, stride > 0, room ? 252 : 232);
    if (!room) {
      for (let lane = 0; lane < 2; lane++)
        for (let slot = 0; slot < 5; slot++) {
          const dir = lane ? 1 : -1,
            u = trafficX(lane, slot, time);
          if (Math.abs(u - cam) > width / 2 + 390) continue;
          g.save();
          g.translate(u, streetView.lanes[lane]);
          const rider = slot === (lane ? 3 : 1);
          if (rider) {
            g.scale((dir * scaleSide.bike[0]) / EBIKE.length, scaleSide.bike[1] / 42);
            drawRider(g, true, walkers[1], u, bike);
          } else {
            const van = slot === (lane ? 0 : 2);
            const model = van ? VAN : SEDAN;
            const [w, h] = van ? scaleSide.van : scaleSide.sedan;
            if (night) glow(dir * (w / 2 + 50), -35, 143, '#ffe28c69');
            g.scale(w / model.length, h / (model.height + 0.62 * VEHICLE_DEPTH));
            drawCar(g, van, dir, (slot + lane) % 4, (u * model.length) / w);
            if (night) glow(dir * (model.length / 2 - 6), -18, 29, '#ffe189db');
          }
          g.restore();
        }
      if (rain)
        for (let i = 0; i < 350; i++)
          rect(
            cam - width / 2 + ((i * 157.34) % width),
            top + ((i * 71 + time * (511 + (i % 5) * 84)) % height),
            1,
            13,
            '#badaff65',
          );
    }
    const shade = g.createLinearGradient(0, top, 0, top + height);
    shade.addColorStop(0, '#120e18b0');
    shade.addColorStop(0.18, '#190e1200');
    shade.addColorStop(0.73, '#130f1400');
    shade.addColorStop(1, '#0a101c75');
    g.fillStyle = shade;
    g.fillRect(cam - width / 2, top, width, height);
    if (!locked && !fade) {
      const who = nearby(),
        n = nearest();
      let text = dialogue.length
        ? dialogue[0] + '   › 空格'
        : who >= 0
          ? 'E   ◇  ' + names[who]
          : room
            ? x < -240
              ? 'E   ↩  出门'
              : room === 'camellia_cafe' && x > 320
                ? 'E   ◇  取餐架'
                : Math.abs(x) < 180
                  ? 'E   ◆  柜台'
                  : ''
            : n
              ? 'E   ◆  ' + n.name
              : '';
      if (pin && !room && pin !== n?.id && !text) {
        const target = shops.find((s) => s.id === pin)!;
        text = (target.x > x ? '→  ' : '←  ') + target.name;
      }
      if (text) {
        const anchor = dialogue.length ? speechX : who >= 0 ? local(who) : x;
        const y = dialogue.length || who >= 0 ? 338 : 397;
        const size=room?22:28;
        g.font = 'bold '+size+'px Microsoft YaHei';
        const w = Math.min(width - 24, g.measureText(text).width + 42);
        const edge = (width - w) / 2 - 10;
        const u = Math.max(cam - edge, Math.min(cam + edge, anchor));
        g.fillStyle = '#161921ed';
        g.beginPath();
        g.roundRect(u - w / 2, y - 34, w, 49, 8);
        g.fill();
        g.beginPath();
        g.moveTo(u - 8, y + 15);
        g.lineTo(u + 8, y + 15);
        g.lineTo(u, y + 24);
        g.fill();
        label(text, u, y, Math.min(size, Math.floor((w - 28) / text.length)), '#ffe1a1');
      }
    }
    if (fade) {
      g.globalAlpha = 1 - Math.abs(fade - 0.27) / 0.27;
      rect(cam - width / 2, top, width, height, '#100f16');
      g.globalAlpha = 1;
    }
  }
  let last = performance.now();
  function loop(now: number) {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!locked && !dialogue.length) time += dt;
    if (fade) {
      fade = Math.max(0, fade - dt);
      if (fade <= 0.27 && transition) {
        transition();
        transition = undefined;
        emit();
      }
    } else if (!locked && !dialogue.length) {
      const dir =
        Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft'));
      const next = stepSide(x, dir, dt, !!room),
        dx = next - x;
      if (dx) {
        facing = dx > 0 ? 'right' : 'left';
        stride += (Math.abs(dx) * 36) / (room ? 252 : 232);
      } else stride = 0;
      x = next;
      const old = Math.floor(minute);
      if (!clockPaused) minute = advanceWander(minute, dt);
      if (old !== Math.floor(minute) || dx) emit();
    }
    cam += ((room ? 0 : x) - cam) * (1 - Math.exp(-8 * dt));
    draw();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
