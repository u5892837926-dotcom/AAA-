import './street-ui.css';
import './street-panels.css';
import { startStreetDemo } from '../street';
import { loadGameConfig } from '../engine/dataLoader';
import { loadOrCreateStreetSession } from '../engine/streetSession';
import { onStreetControllerReady } from './streetBridge';
import { StreetOverlay } from './streetOverlay';

async function bootstrapStreetApp(): Promise<void> {
  const canvas = document.querySelector('canvas');
  if (canvas) {
    startStreetDemo(canvas);
  }

  const root = document.getElementById('street-ui');
  if (!root) return;

  try {
    const config = await loadGameConfig();
    const { state, loadedFromSave } = await loadOrCreateStreetSession(config);
    onStreetControllerReady((controller) => {
      new StreetOverlay(root, config, controller, state, loadedFromSave);
    });
  } catch (err) {
    const banner = document.createElement('div');
    banner.className = 'dq-toast';
    banner.textContent = `东桥街状态加载失败：${err instanceof Error ? err.message : '未知错误'}`;
    root.append(banner);
  }
}

void bootstrapStreetApp();
