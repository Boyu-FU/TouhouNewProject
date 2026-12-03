// ============================================================
// useGameStore.ts —— Zustand 全局状态 + localStorage 存档
// ============================================================
import { create } from 'zustand';

const SAVE_KEY = 'th_core_td_save_v3';

interface SaveData {
  highestWave: number;
  totalWins: number;
  collectionUnlocked: string[]; // 已见过的角色 id
}

interface GameStore {
  // 持久化
  save: SaveData;
  load: () => void;
  recordHighest: (wave: number) => void;
  recordWin: () => void;
  unlockUnit: (id: string) => void;

  // 临时
  replaceModalCfg: string | null; // 待替换的 N_UPGRADE 配置 id
  showReplaceModal: boolean;
  showUnitDetail: string | null;
  showGameOver: boolean;
  gameOverVictory: boolean;
  showStartScreen: boolean;
  setReplaceModal: (id: string | null) => void;
  setShowUnitDetail: (id: string | null) => void;
  setGameOver: (v: boolean, victory?: boolean) => void;
  setShowStart: (v: boolean) => void;
}

function defaultSave(): SaveData {
  return { highestWave: 0, totalWins: 0, collectionUnlocked: [] };
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    const obj = JSON.parse(raw) as SaveData;
    return { ...defaultSave(), ...obj };
  } catch {
    return defaultSave();
  }
}

function persist(s: SaveData) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
}

export const useGameStore = create<GameStore>((set, get) => ({
  save: defaultSave(),
  load: () => set({ save: loadSave() }),
  recordHighest: (wave) => {
    const s = get().save;
    if (wave > s.highestWave) {
      const next = { ...s, highestWave: wave };
      persist(next);
      set({ save: next });
    }
  },
  recordWin: () => {
    const s = get().save;
    const next = { ...s, totalWins: s.totalWins + 1 };
    persist(next);
    set({ save: next });
  },
  unlockUnit: (id) => {
    const s = get().save;
    if (s.collectionUnlocked.includes(id)) return;
    const next = { ...s, collectionUnlocked: [...s.collectionUnlocked, id] };
    persist(next);
    set({ save: next });
  },

  replaceModalCfg: null,
  showReplaceModal: false,
  showUnitDetail: null,
  showGameOver: false,
  gameOverVictory: false,
  showStartScreen: true,

  setReplaceModal: (id) => set({ replaceModalCfg: id, showReplaceModal: id !== null }),
  setShowUnitDetail: (id) => set({ showUnitDetail: id }),
  setGameOver: (v, victory = false) => set({ showGameOver: v, gameOverVictory: victory }),
  setShowStart: (v) => set({ showStartScreen: v }),
}));
