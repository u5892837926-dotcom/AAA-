import './street-ui.css';
import './street-panels.css';
import './street-menu.css';
import './side.css';
import './intro.css';
import './paper.css';
import { startSide } from './side';
import { startStreetDemo } from '../street';
import { installAutoplayUnlock, pixelAudio } from '../engine/audio';
import { loadGameConfig } from '../engine/dataLoader';
import { formatMoney } from '../engine/formatters';
import { loadGameAsync } from '../engine/storage';
import {
  STREET_SAVE_SLOT,
  persistStreetState,
  resetStreetSession,
  type StreetNewGameSetup,
} from '../engine/streetSession';
import {
  applySettings,
  dateLabel,
  extractAudioPreferences,
  hasStoredSettings,
  loadSettings,
  mergeAudioPreferences,
} from './controls';
import { StreetMainMenu } from './mainMenu';
import { runNewGameFlow } from './newGameFlow';
import { onStreetControllerReady } from './streetBridge';
import { StreetOverlay } from './streetOverlay';

async function bootstrapStreetApp(): Promise<void> {
  installAutoplayUnlock();

  const canvas = document.querySelector('canvas');
  if (!canvas) return;

  const root = document.getElementById('street-ui');
  if (!root) return;

  try {
    const config = await loadGameConfig();
    const params = new URLSearchParams(window.location.search);
    const skipMenu = params.has('skipMenu') || (params.has('classic') && !params.has('menu'));
    // 调试 / 自动化入口（?skipIntro / ?perf / ?skipMenu / ?classic）不跑开场 8 镜与取名流程。
    const skipIntro =
      params.has('skipIntro') ||
      params.has('perf') ||
      params.has('skipMenu') ||
      (params.has('classic') && !params.has('menu'));

    const settings = loadSettings();
    const existingSave = await loadGameAsync(STREET_SAVE_SLOT, config);
    if (!hasStoredSettings() && existingSave?.audioPreferences) {
      Object.assign(settings, mergeAudioPreferences(settings, existingSave.audioPreferences));
    }
    applySettings(root, settings);

    const classic = params.has('classic');
    const side = params.has('side');
    const stopPreview = !side || !skipMenu ? startStreetDemo(canvas,!classic&&!side) : undefined;
    let starting = false;
    let menu: StreetMainMenu | undefined;
    const launch = async (fresh: boolean, setup?: StreetNewGameSetup) => {
      if (starting) return;
      starting = true;
      try {
        const base = fresh
          ? await resetStreetSession(config, STREET_SAVE_SLOT, setup)
          : existingSave!;
        const state = { ...base, audioPreferences: extractAudioPreferences(settings) };
        if (!(await persistStreetState(state))) throw new Error('存档写入失败');
        menu?.destroy();
        if (side) {
          stopPreview?.();
          startSide(canvas, state.clockMinutes ?? 510);
        }
        onStreetControllerReady((controller) => {
          controller.setMenuMode(false);
          controller.side?.setTime(state.clockMinutes ?? 510);
          new StreetOverlay(root, config, controller, state, !fresh);
        });
      } catch (error) {
        starting = false;
        window.alert(error instanceof Error ? error.message : '载入失败');
      }
    };
    if (skipMenu) {
      await launch(!existingSave);
      return;
    }
    onStreetControllerReady((controller) => {
      controller.setHudDelegated(true);
      controller.setMenuMode(true);
    });
    pixelAudio.setTrack('menu');
    pixelAudio.setEnvironment({ scene: 'menu', period: 2, rain: false });
    menu = new StreetMainMenu({
      root,
      settings,
      hasSave: !!existingSave,
      saveSummary: existingSave
        ? dateLabel(existingSave.turn) + ' · 现金 ' + formatMoney(existingSave.cash)
        : undefined,
      onContinue: () => {
        if (existingSave) void launch(false);
      },
      onStart: () => {
        if (existingSave && !window.confirm('重新开始会覆盖自动存档，确定继续吗？')) return;
        if (skipIntro) {
          void launch(true);
          return;
        }
        // 新游戏流程：黑屏 8 镜（可跳过）→ 取名 → 出身 → 天赋 → 确认 → 进街。
        void runNewGameFlow({ config }).then((setup) => {
          if (setup) void launch(true, setup);
        });
      },
    });
  } catch (err) {
    const banner = document.createElement('div');
    banner.className = 'dq-toast';
    banner.textContent = `东桥街状态加载失败：${err instanceof Error ? err.message : '未知错误'}`;
    root.append(banner);
  }
}

void bootstrapStreetApp();
