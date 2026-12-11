// ============================================================
// portraits.ts —— 角色立绘清单（v3.8：一人一图，禁止取模复用）
// 未通过身份审核的图明确标记 pending，不用随机图掩盖缺项。
// ============================================================
import { ALL_CORE_UNITS } from './coreUnits';
import { ALL_FACTION_RSRS } from './factionUnits';
import { DANBOORU_PORTRAITS } from './danbooruPortraits';

const P = 'assets/portraits/';
const G = `${P}generated/`;

export interface PortraitAsset {
  id: string;
  name: string;
  /** 商店 / 背包 / 详情半身图 */
  portrait: string;
  /** 场上全身图：当前与本人立绘同图，待专属全身素材替换 */
  field: string;
  /** 缩略图统一从上沿裁切 */
  crop: 'top';
  /** 足底锚点（相对精灵高度的比例） */
  footAnchorY: number;
  source: string;
  license: string;
  status: 'approved' | 'unverified' | 'pending';
  /** 身份是否经角色特征逐张核对（与授权状态相互独立） */
  identityVerified: boolean;
  /** 可追溯的原作编号，如 Pixiv 作品 ID */
  originId?: string;
}

/** 来自 Taisei Project（CC BY 4.0）的角色立绘 */
const CC_BY_PORTRAITS: Record<string, string> = {
  ssr_reimu: `${P}reimu.webp`,
  n_marisa: `${P}marisa.webp`,
  n_youmu: `${P}youmu.webp`,
  r_cirno: `${P}cirno.webp`,
  // Taisei 的 Hina Kagiyama（键山雏）身份经角色表核对，绿发红裙+注连绳特征一致
  r_keyaki: `${P}hina.webp`,
};

/**
 * 身份已逐张核对、来源可追溯，但授权未确认的同人图。
 * 页面标题保证角色身份，文件名保留 Pixiv 作品 ID 供原作者追溯；
 * 站点无授权声明，因此状态为 unverified，不冒充 CC BY。
 */
interface FanArtSource { path: string; originId: string }
const FAN_ART_PORTRAITS: Record<string, FanArtSource> = {
  n_sakuya: { path: `${P}sakuya.webp`, originId: 'pixiv:69432547' },
  n_sanae: { path: `${P}sanae.webp`, originId: 'pixiv:56884409' },
  n_alice: { path: `${P}alice.webp`, originId: 'pixiv:58024611' },
  n_patchouli: { path: `${P}patchouli.webp`, originId: 'pixiv:62608869' },
};

const ALL_UNITS = [...ALL_CORE_UNITS, ...ALL_FACTION_RSRS];
export const PORTRAIT_MANIFEST: Record<string, PortraitAsset> = {};

let generatedIndex = 0;
for (const unit of ALL_UNITS) {
  const cc = CC_BY_PORTRAITS[unit.id];
  if (cc) {
    PORTRAIT_MANIFEST[unit.id] = {
      id: unit.id, name: unit.name, portrait: cc, field: cc, crop: 'top',
      footAnchorY: 0.88, source: 'Taisei Project', license: 'CC BY 4.0',
      status: 'approved', identityVerified: true,
    };
    continue;
  }
  const fanArt = FAN_ART_PORTRAITS[unit.id];
  if (fanArt) {
    PORTRAIT_MANIFEST[unit.id] = {
      id: unit.id, name: unit.name, portrait: fanArt.path, field: fanArt.path, crop: 'top',
      footAnchorY: 0.88,
      source: `ACG图包网 · ${fanArt.originId}`,
      license: '授权未确认（同人作品，版权归原作者）',
      status: 'unverified', identityVerified: true, originId: fanArt.originId,
    };
    continue;
  }
  const danbooru = DANBOORU_PORTRAITS[unit.id];
  if (danbooru) {
    PORTRAIT_MANIFEST[unit.id] = {
      id: unit.id, name: unit.name, portrait: danbooru.path, field: danbooru.path, crop: 'top',
      footAnchorY: 0.88,
      source: `Danbooru · ${danbooru.originId}`,
      license: '同人作品，授权未确认（版权归原作者）',
      status: 'unverified', identityVerified: true, originId: danbooru.originId,
    };
    continue;
  }
  // 80 张项目生成图按清单顺序一对一分配；不循环、不取模复用
  generatedIndex++;
  const path = `${G}p${String(generatedIndex).padStart(2, '0')}.webp`;
  PORTRAIT_MANIFEST[unit.id] = {
    id: unit.id, name: unit.name, portrait: path, field: path, crop: 'top',
    footAnchorY: 0.9, source: '项目生成（逐角色提示词）', license: '待人工审核',
    status: 'pending', identityVerified: false,
  };
}

/** 商店卡 / 背包 / 详情中的角色立绘 */
export function portraitFor(unitId: string): string | null {
  return PORTRAIT_MANIFEST[unitId]?.portrait ?? null;
}

/** 场上单位图：与商店/详情使用同一角色本人素材，不再复用 32 张 Q 版小人 */
export function chibiFor(unitId: string): string | null {
  return PORTRAIT_MANIFEST[unitId]?.field ?? null;
}

/** 尚无本人素材、仍用生成图占位的一览 */
export function pendingPortraitIds(): string[] {
  return Object.values(PORTRAIT_MANIFEST).filter(a => a.status === 'pending').map(a => a.id);
}

/** 身份已核对、授权待确认的一览 */
export function unverifiedPortraitIds(): string[] {
  return Object.values(PORTRAIT_MANIFEST).filter(a => a.status === 'unverified').map(a => a.id);
}
