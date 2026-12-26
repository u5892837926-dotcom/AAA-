export interface DesktopSaveMeta {
  slot: string;
  savedAt: string;
  ageLabel: string;
  turn: number;
  cash: number;
  originId: string;
}

export interface DesktopBridgeApi {
  isDesktop: true;
  getSavesDir: () => Promise<string>;
  saveSlot: (slot: string, rawJson: string) => Promise<boolean>;
  loadSlot: (slot: string) => Promise<string | null>;
  listSlots: () => Promise<Array<{ slot: string; rawJson: string }>>;
  clearAllSlots: () => Promise<boolean>;
  quitApp?: () => Promise<boolean>;
}

declare global {
  interface Window {
    desktopApi?: DesktopBridgeApi;
  }
}

export {};
