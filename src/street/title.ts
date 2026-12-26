import { button, el, applySettings, loadSettings } from './controls';
import { settingsView } from './phone';
import { pixelAudio } from '../engine/audio';
import { drawCar } from '../streetVehicles';
import { streetPose } from './heroFrames';

export function title(
  c: HTMLCanvasElement,
  root: HTMLElement,
  hasSave: boolean,
  play: (fresh: boolean) => Promise<void>,
) {
  const city = new Image();
  city.src = './assets/map/diorama_living.png';
  const crowd = ['student', 'commuter', 'elder', 'office_lady', 'auntie'].map((name) => {
    const p = new Image();
    p.src = './assets/sprites/walkers/' + name + '.png';
    return p;
  });
  const g = c.getContext('2d')!,
    settings = loadSettings();
  applySettings(root, settings);
  const menu = el('section', 'title-screen'),
    nav = el('nav'),
    logo = el('div', 'logo');
  logo.append(el('small', '', '东 桥 街　 /　 D O N G Q I A O'), el('strong', '', '搞钱人生'));
  menu.append(logo, nav);
  root.replaceChildren(menu);
  let stopped = false,
    popup: HTMLElement | undefined,
    busy = false;
  const close = () => {
    popup?.remove();
    popup = undefined;
    nav.inert = false;
  };
  function ask(label: string) {
    close();
    nav.inert = true;
    popup = el('div', 'dq-overlay');
    const panel = el('section', 'dq-panel'),
      body = el('div', 'dq-scroll title-dialog');
    body.append(el('h2', '', label));
    panel.append(body);
    popup.append(panel);
    root.append(popup);
    return body;
  }
  async function launch(fresh: boolean) {
    if (busy) return;
    busy = true;
    stopped = true;
    removeEventListener('keydown', key);
    close();
    try {
      await play(fresh);
    } catch {
      busy = false;
      stopped = false;
      addEventListener('keydown', key);
      requestAnimationFrame(draw);
      ask('无法读取或保存进度').append(button('dq-cta', '返回', close));
    }
  }
  function start() {
    if (!hasSave) return launch(true);
    ask('重新开始将覆盖自动存档').append(
      button('dq-outline', '取消', close),
      button('dq-cta', '确认开始', () => launch(true)),
    );
  }
  function options() {
    const b = ask('游戏设置');
    settingsView(b, { settings, root });
    b.append(button('dq-cta', '完成', close));
  }
  function quit() {
    ask('退出游戏？').append(
      button('dq-outline', '返回', close),
      button('dq-cta', '退出', () => {
        if ('desktopApi' in window || window.opener) window.close();
        else {
          stopped = true;
          removeEventListener('keydown', key);
          pixelAudio.setLevels(0, 0);
          root.replaceChildren(
            el('div', 'title-screen ended', '已退出游戏　·　可关闭此标签页'),
            button('return-title', '返回标题', () => location.reload()),
          );
        }
      }),
    );
  }
  const entries = [
    button('', '继续游戏', () => launch(false), !hasSave),
    button('', '开始游戏', start),
    button('', '设置', options),
    button('', '退出游戏', quit),
  ];
  let cursor = hasSave ? 0 : 1;
  function select(i: number) {
    if (entries[i].disabled) return;
    cursor = i;
    entries.forEach((e, j) => e.classList.toggle('active', i === j));
  }
  entries.forEach((entry, i) => {
    entry.onmouseenter = () => select(i);
    entry.onfocus = () => select(i);
    nav.append(entry);
  });
  select(cursor);
  function key(e: KeyboardEvent) {
    if (popup) {
      if (e.key === 'Escape') close();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      entries[cursor].click();
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      let i = cursor;
      do {
        i = (i + (e.key === 'ArrowUp' ? 3 : 1)) % 4;
      } while (entries[i].disabled);
      select(i);
      entries[i].focus();
    }
  }
  addEventListener('keydown', key);
  // Browser playback starts on a gesture. An optional licensed track can be supplied as audio[data-music].
  const audio = () => {
    pixelAudio.unlock();
    void document
      .querySelector<HTMLAudioElement>('audio[data-music]')
      ?.play()
      .catch(() => {});
  };
  menu.addEventListener('pointerdown', audio, { once: true });
  menu.addEventListener('keydown', audio, { once: true });
  function draw(ms: number) {
    if (stopped) return;
    if (c.width !== innerWidth || c.height !== innerHeight) {
      c.width = innerWidth;
      c.height = innerHeight;
    }
    const t = ms * 0.001,
      z = Math.max(c.width / 1600, c.height / 900) * (1.065 + 0.025 * Math.sin(t * 0.095));
    g.setTransform(
      z,
      0,
      0,
      z,
      c.width / 2 - z * (800 + 23 * Math.cos(t * 0.14)),
      c.height / 2 - z * 450,
    );
    if (city.naturalWidth) g.drawImage(city, 0, 0, 1600, 900);
    // Centre lines in the source city's 960 × 540 coordinate system.
    g.save();
    g.scale(1600 / 960, 1600 / 960);
    for (const [road, [x0, y0, x1, y1]] of [
      [-12, 317, 574, -9],
      [316, 139, 980, 487],
      [-20, 510, 426, 252],
    ].entries()) {
      const angle = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 0; i < 4; i++) {
        const u = (t * 0.055 + i * 0.25 + road * 0.16) % 1;
        g.save();
        g.translate(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u);
        g.rotate(angle);
        g.translate(0, 8);
        g.globalAlpha = Math.min(1, u * 18, (1 - u) * 18);
        g.scale(0.19, 0.19);
        drawCar(g, i === 0, 1, (i + road) % 4, t * 170);
        g.globalCompositeOperation = 'screen';
        const l = g.createRadialGradient(86, 0, 1, 86, 0, 78);
        l.addColorStop(0, '#ffefaabc');
        l.addColorStop(1, '#fdc14500');
        g.fillStyle = l;
        g.fillRect(10, -70, 150, 140);
        g.restore();
      }
      for (const [i, p] of crowd.entries()) {
        if (!p.naturalWidth) continue;
        const u = (i * 0.211 + t * 0.015 + road * 0.33) % 1;
        g.drawImage(
          streetPose(p, 'right', t * 32, true).frame,
          x0 + (x1 - x0) * u,
          y0 + (y1 - y0) * u - 39,
          9,
          14,
        );
      }
    }
    g.restore();
    g.save();
    g.globalCompositeOperation = 'screen';
    for (const [x, y] of [
      [180, 145],
      [350, 238],
      [680, 143],
      [460, 630],
      [848, 768],
      [938, 395],
      [1130, 174],
      [223, 736],
    ]) {
      const a = g.createRadialGradient(x, y, 1, x, y, 78);
      a.addColorStop(0, '#ffad4d9c');
      a.addColorStop(1, '#ef692600');
      g.fillStyle = a;
      g.globalAlpha = 0.7 + 0.25 * Math.sin(t + x);
      g.fillRect(x - 81, y - 81, 162, 162);
    }
    g.restore();
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
}
