import './street-ui.css';
import './street-panels.css';
import './street-menu.css';
import './side.css';
import { startSide } from './side';
import { title } from './title';
import { startStreetDemo } from '../street';
import { installAutoplayUnlock, pixelAudio } from '../engine/audio';
import { loadGameConfig } from '../engine/dataLoader';
import { formatMoney } from '../engine/formatters';
import { loadGameAsync } from '../engine/storage';
import {
  STREET_SAVE_SLOT,
  loadOrCreateStreetSession,
  persistStreetState,
  resetStreetSession,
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

    const settings = loadSettings();
    const existingSave = await loadGameAsync(STREET_SAVE_SLOT, config);
    if (!hasStoredSettings() && existingSave?.audioPreferences) {
      Object.assign(settings, mergeAudioPreferences(settings, existingSave.audioPreferences));
    }
    applySettings(root, settings);

    if (!params.has('classic')) {
      const launch = async (fresh: boolean) => {
        const base = fresh ? await resetStreetSession(config) : existingSave!;
        const state = { ...base, audioPreferences: extractAudioPreferences(settings) };
        await persistStreetState(state);
        startSide(canvas, state.clockMinutes ?? 510);
        onStreetControllerReady((controller) => new StreetOverlay(root, config, controller, state, !fresh));
      };
      if (skipMenu) await launch(!existingSave);
      else {
        pixelAudio.setTrack('menu');
        pixelAudio.setEnvironment({ scene: 'menu', period: 2, rain: false });
        title(canvas, root, !!existingSave, settings, launch);
      }
      return;
    }

    startStreetDemo(canvas);
    onStreetControllerReady((controller) => {
      const mountGame = (state: NonNullable<typeof existingSave>, loadedFromSave: boolean) => {
        controller.setMenuMode(false);
        new StreetOverlay(root, config, controller, state, loadedFromSave);
      };

      if (skipMenu) {
        if (existingSave) {
          mountGame(existingSave, true);
        } else {
          void loadOrCreateStreetSession(config).then(({ state, loadedFromSave }) => {
            mountGame(state, loadedFromSave);
          });
        }
        return;
      }

      // Main menu: live elevated Dongqiao Street background with dusk mood & soft menu music
      controller.setHudDelegated(true);
      controller.setMenuMode(true);
      pixelAudio.setTrack('menu');
      pixelAudio.setEnvironment({ scene: 'menu', period: 2, rain: false });

      const saveSummary = existingSave
        ? `${dateLabel(existingSave.turn)} · 现金 ${formatMoney(existingSave.cash)}`
        : undefined;

      let menu: StreetMainMenu | null = null;
      menu = new StreetMainMenu({
        root,
        hasSave: Boolean(existingSave),
        saveSummary,
        settings,
        onContinue: () => {
          if (!existingSave) return;
          menu?.destroy();
          const resumed = {
            ...existingSave,
            audioPreferences: extractAudioPreferences(settings),
          };
          void persistStreetState(resumed);
          mountGame(resumed, true);
        },
        onStart: () => {
          menu?.destroy();
          void resetStreetSession(config).then((fresh) => {
            const withAudio = {
              ...fresh,
              audioPreferences: extractAudioPreferences(settings),
            };
            void persistStreetState(withAudio);
            mountGame(withAudio, false);
          });
        },
      });
    });
  } catch (err) {
    const banner = document.createElement('div');
    banner.className = 'dq-toast';
    banner.textContent = `东桥街状态加载失败：${err instanceof Error ? err.message : '未知错误'}`;
    root.append(banner);
  }
}

void bootstrapStreetApp();
