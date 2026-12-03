// ============================================================
// AudioManager.ts —— 仅背景音乐（CC BY 素材见 public/assets/CREDITS.md）
// ============================================================

export type BgmKey = 'menu' | 'battle' | 'boss';

const BGM_URLS: Record<BgmKey, string> = {
  menu: 'assets/audio/menu.opus',
  battle: 'assets/audio/stage1.opus',
  boss: 'assets/audio/stage3boss.opus',
};

class AudioManager {
  private bgm: Record<string, HTMLAudioElement> = {};
  private current: BgmKey | null = null;
  private muted = false;
  private unlocked = false;

  /** 浏览器要求用户手势后才能播放，第一次交互时调用 */
  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.current) this.playBgm(this.current, true);
  }

  setMuted(v: boolean) {
    this.muted = v;
    Object.values(this.bgm).forEach(a => { a.muted = v; });
    if (!v && this.current) this.playBgm(this.current, true);
  }

  isMuted() { return this.muted; }

  playBgm(key: BgmKey, force = false) {
    if (this.current === key && !force) return;
    if (!this.unlocked) { this.current = key; return; }
    Object.values(this.bgm).forEach(a => a.pause());
    let audio = this.bgm[key];
    if (!audio) {
      try {
        audio = new Audio(BGM_URLS[key]);
        audio.loop = true;
        audio.volume = 0.32;
        audio.muted = this.muted;
        this.bgm[key] = audio;
      } catch {
        // 音频不可用时静默降级，绝不阻塞战斗
        return;
      }
    }
    this.current = key;
    try {
      void audio.play().catch(() => { /* 浏览器可能阻止自动播放 */ });
    } catch { /* 静音降级 */ }
  }
}

export const gameAudio = new AudioManager();
