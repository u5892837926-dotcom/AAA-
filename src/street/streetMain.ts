import './street-ui.css';
import './street-panels.css';
import { startStreetDemo } from '../street';
import { loadGameConfig } from '../engine/dataLoader';
import './side.css';
import { startSide } from './side';
import { title } from './title';
import { loadGameAsync } from '../engine/storage';
import { resetStreetSession, loadOrCreateStreetSession } from '../engine/streetSession';
import { onStreetControllerReady } from './streetBridge';
import { StreetOverlay } from './streetOverlay';

async function bootstrapStreetApp(): Promise<void> {
  const canvas = document.querySelector('canvas');
  if (!canvas) return;
  const root = document.getElementById('street-ui');
  if (!root) return;

  try {
    const config = await loadGameConfig();
    const search = new URLSearchParams(location.search);
    if (search.has('classic')) {
      const { state, loadedFromSave } = await loadOrCreateStreetSession(config);
      startStreetDemo(canvas);
      onStreetControllerReady(
        (controller) => new StreetOverlay(root, config, controller, state, loadedFromSave),
      );
      return;
    }
    const saved = await loadGameAsync('auto', config);
    title(canvas, root, !!saved, async (fresh) => {
      const state = fresh ? await resetStreetSession(config) : saved!;
      startSide(canvas, state.clockMinutes ?? 510);
      onStreetControllerReady(
        (controller) => new StreetOverlay(root, config, controller, state, !fresh),
      );
    });
  } catch (err) {
    const banner = document.createElement('div');
    banner.className = 'dq-toast';
    banner.textContent = `东桥街状态加载失败：${err instanceof Error ? err.message : '未知错误'}`;
    root.append(banner);
  }
}

void bootstrapStreetApp();
