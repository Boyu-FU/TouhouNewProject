// ============================================================
// portraits.ts —— 角色立绘清单（v3.8：一人一图，禁止取模复用）
// 未通过身份审核的图明确标记 pending，不用随机图掩盖缺项。
// ============================================================
import { ALL_CORE_UNITS } from './coreUnits';
import { ALL_FACTION_RSRS } from './factionUnits';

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
  status: 'approved' | 'pending';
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

const ALL_UNITS = [...ALL_CORE_UNITS, ...ALL_FACTION_RSRS];
export const PORTRAIT_MANIFEST: Record<string, PortraitAsset> = {};

let generatedIndex = 0;
for (const unit of ALL_UNITS) {
  const cc = CC_BY_PORTRAITS[unit.id];
  if (cc) {
    PORTRAIT_MANIFEST[unit.id] = {
      id: unit.id, name: unit.name, portrait: cc, field: cc, crop: 'top',
      footAnchorY: 0.88, source: 'Taisei Project', license: 'CC BY 4.0', status: 'approved',
    };
    continue;
  }
  // 80 张项目生成图按清单顺序一对一分配；不循环、不取模复用
  generatedIndex++;
  const path = `${G}p${String(generatedIndex).padStart(2, '0')}.webp`;
  PORTRAIT_MANIFEST[unit.id] = {
    id: unit.id, name: unit.name, portrait: path, field: path, crop: 'top',
    footAnchorY: 0.9, source: '项目生成（逐角色提示词）', license: '待人工审核',
    status: 'pending',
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

/** 未审核角色清单，供验收时核对 */
export function pendingPortraitIds(): string[] {
  return Object.values(PORTRAIT_MANIFEST).filter(a => a.status === 'pending').map(a => a.id);
}
