// ============================================================
// UnitDetailModal.tsx —— 场上/背包单位详情（图片 / 技能 / 成长 / 60% 出售）
// ============================================================
import React from 'react';
import type { DeployedUnit } from '@/types';
import { FACTION_NAMES } from '@/types';
import { currentAttack, attackInterval } from '@/engine/TowerEntity';
import type { GameEngine } from '@/engine/GameEngine';
import { portraitFor } from '@/data/portraits';
import { skillVisual, categoryColor, countSkillCategories } from '@/data/skillIcons';

interface Props {
  unit: DeployedUnit | null;
  engine: GameEngine | null;
  gold: number;
  /** 例如「场上 · 1 号阵眼」或「背包 · 第 3 格」 */
  location: string;
  onClose: () => void;
  onSell?: () => void;
  canDeploy?: boolean;
  onDeploy?: () => void;
  onUltimateMode?: (mode: 'auto' | 'hold') => void;
  onTargetPriority?: (priority: 'front' | 'strongest' | 'lowestHp') => void;
  onCastUltimate?: () => void;
}

const rarityColor: Record<string, string> = {
  N_STACK: '#4ecdc4', N_UPGRADE: '#6fc45a', R: '#5aa9ff', SR: '#ff9f43', SSR: '#ff6b6b',
};

/** 基础价值 × 星级系数 × 60%（与 GameEngine.sellValue 保持一致） */
function sellValueOf(u: DeployedUnit): number {
  if (u.config.rarity === 'SSR') return -1;
  if (u.config.rarity === 'R' || u.config.rarity === 'SR') {
    const mult = u.level === 1 ? 1 : u.level === 2 ? 1.5 : 2.5;
    return Math.round(u.config.basePrice * mult * 0.6);
  }
  if (u.config.rarity === 'N_STACK') return Math.round(u.config.basePrice * (u.stacks ?? 1) * 0.5);
  return Math.round(u.config.basePrice * (1 + (u.level - 1) * 0.15) * 0.5);
}

export const UnitDetailModal: React.FC<Props> = ({
  unit: u, engine, gold, location, onClose, onSell,
  canDeploy, onDeploy, onUltimateMode, onTargetPriority, onCastUltimate,
}) => {
  if (!u) return null;
  const color = rarityColor[u.config.rarity];
  const portrait = portraitFor(u.config.id);
  const isRegular = u.config.rarity === 'R' || u.config.rarity === 'SR';
  const isGrowable = u.config.rarity === 'SSR' || u.config.rarity === 'N_UPGRADE';
  const hasUltimate = u.config.skills.some(s => s.trigger === 'ultimate'
    && (s.unlockLevel === undefined || s.unlockLevel <= u.level));
  const refund = sellValueOf(u);
  const skillCounts = countSkillCategories(u.config.skills);

  return (
    <div className="absolute inset-0 z-40 flex items-end bg-[#4a3525]/40" onClick={onClose}>
      <div className="w-full max-h-[84%] overflow-auto bg-[#fffdf6] border-t-4 border-[#4a3525] rounded-t-3xl p-3 animate-pop" onClick={e => e.stopPropagation()} style={{ boxShadow: '0 -5px 0 rgba(74,53,37,0.18)' }}>
        <div className="flex items-center gap-3 mb-3">
          <div className="w-20 h-24 rounded-2xl overflow-hidden relative flex items-center justify-center text-2xl font-extrabold shrink-0 border-[3px] border-[#4a3525]"
            style={{ background: color, boxShadow: `0 0 0 2px #fffdf6, 0 0 12px ${color}80` }}>
            <img src={portrait ?? undefined} alt={u.config.name} className="w-full h-full object-cover object-top" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold text-[#4a3525] truncate">{u.config.name}</span>
              <span className="chip px-1.5 py-0.5 text-[9px] font-extrabold" style={{ background: color }}>{u.config.rarity}</span>
            </div>
            <div className="text-[10px] text-[#7a6651]">{FACTION_NAMES[u.config.faction]} · {location}</div>
            <div className="text-[10px] font-extrabold text-[#e29b12]">
              {isRegular ? '★'.repeat(u.level) + '☆'.repeat(3 - u.level)
                : u.config.rarity === 'N_STACK' ? `${u.stacks ?? 1}/${u.config.maxStack ?? 10} 层`
                : `Lv.${u.level}/${u.config.maxLevel ?? 10}`}
            </div>
          </div>
          <button onClick={onClose} className="cartoon-btn w-7 h-7 text-[#4a3525] text-lg leading-none">×</button>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-2 text-center">
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">攻击</div>
            <div className="text-sm font-extrabold text-[#4a3525]">{currentAttack(u)}</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">攻速</div>
            <div className="text-sm font-extrabold text-[#4a3525]">{(1 / attackInterval(u)).toFixed(1)}/s</div>
          </div>
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl p-2">
            <div className="text-[9px] text-[#7a6651]">射程</div>
            <div className="text-sm font-extrabold text-[#4a3525]">{u.config.range}</div>
          </div>
        </div>

        {/* 攻 / 魔 / 辅 技能构成 */}
        <div className="flex gap-1.5 mb-2">
          {(['attack', 'magic', 'support'] as const).map(cat => {
            const icons = cat === 'attack' ? '⚔️' : cat === 'magic' ? '🔮' : '✨';
            const labels = cat === 'attack' ? '攻击技' : cat === 'magic' ? '魔法技' : '辅助技';
            return (
              <div key={cat} className="flex-1 flex items-center justify-center gap-1 rounded-lg border-2 bg-white px-1 py-1"
                style={{ borderColor: categoryColor(cat) }}>
                <span className="text-[13px]">{icons}</span>
                <span className="text-[9px] font-extrabold text-[#7a6651]">{labels}</span>
                <span className="text-[11px] font-extrabold" style={{ color: categoryColor(cat) }}>{skillCounts[cat]}</span>
              </div>
            );
          })}
        </div>

        {isGrowable && (
          <div className="bg-white border-2 border-[#e6d8b8] rounded-xl px-3 py-2 mb-2">
            <div className="flex justify-between text-[10px] font-bold text-[#7a6651]">
              <span>击杀进化进度</span>
              <span>{u.kills ?? 0} / {u.nextLevelAt ?? 0} → Lv.{Math.min((u.config.maxLevel ?? 10), u.level + 1)}</span>
            </div>
            <div className="h-2 mt-1 rounded-full bg-[#efe6d2] border border-[#4a3525] overflow-hidden">
              <div className="h-full bg-[#ffd93d]" style={{ width: `${Math.min(100, (u.kills ?? 0) / Math.max(1, u.nextLevelAt ?? 1) * 100)}%` }} />
            </div>
          </div>
        )}

        <div className="text-[10px] text-[#7a6651] mb-2">{u.config.desc}</div>

        <div className="mb-3">
          <div className="text-[10px] font-extrabold text-[#e29b12] mb-1">技能列表（已解锁 / 待解锁）</div>
          {u.config.skills.map(s => {
            const unlocked = s.unlockLevel === undefined || s.unlockLevel <= u.level;
            const visual = skillVisual(s);
            const catColor = categoryColor(visual.category);
            return (
              <div key={s.id} className={`rounded-xl px-2 py-1.5 mb-1 border-2 flex items-start gap-2 ${unlocked ? 'bg-white border-[#d8e8c8]' : 'bg-[#f3ede0] border-[#e0d6c0] opacity-60'}`}>
                <span className="shrink-0 w-7 h-7 rounded-lg border-2 flex items-center justify-center text-[15px]"
                  style={{ background: `${catColor}22`, borderColor: catColor }}>{visual.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[12px] font-extrabold text-[#4a3525]">{s.name}</span>
                    <span className="text-[8px] font-extrabold px-1 rounded" style={{ background: catColor, color: '#fff' }}>{visual.label}</span>
                    {s.unlockLevel !== undefined && (
                      <span className="text-[9px] text-[#7a6651]">{isRegular ? `★${s.unlockLevel}` : `Lv.${s.unlockLevel}`} 解锁</span>
                    )}
                    {unlocked && <span className="ml-auto text-[9px] font-extrabold text-[#4caf50]">已激活</span>}
                  </div>
                  <div className="text-[10px] text-[#7a6651] mt-0.5">{s.description}</div>
                </div>
              </div>
            );
          })}
        </div>

        {(canDeploy || hasUltimate) && (
          <div className="flex flex-wrap gap-1.5 mb-2">
            {canDeploy && (
              <button onClick={() => { onDeploy?.(); onClose(); }} className="cartoon-btn px-2 py-1 bg-[#b8ec72] text-[#4a3525] text-[10px] font-extrabold">部署到选中阵眼</button>
            )}
            {hasUltimate && onUltimateMode && (
              <button onClick={() => onUltimateMode(u.ultimateMode === 'hold' ? 'auto' : 'hold')}
                className="cartoon-btn px-2 py-1 bg-white text-[#4a3525] text-[10px] font-extrabold">
                大招：{u.ultimateMode === 'hold' ? '保留' : '自动'}
              </button>
            )}
            {hasUltimate && u.ultimateMode === 'hold' && onCastUltimate && (
              <button onClick={onCastUltimate} className="cartoon-btn px-2 py-1 bg-[#ffd93d] text-[#4a3525] text-[10px] font-extrabold">立即释放</button>
            )}
            {onTargetPriority && (
              <button onClick={() => {
                const next = u.targetPriority === 'front' ? 'strongest'
                  : u.targetPriority === 'strongest' ? 'lowestHp' : 'front';
                onTargetPriority(next);
              }} className="cartoon-btn px-2 py-1 bg-white text-[#4a3525] text-[10px] font-extrabold">
                目标：{u.targetPriority === 'strongest' ? '最强'
                  : u.targetPriority === 'lowestHp' ? '最低血' : '最前'}
              </button>
            )}
          </div>
        )}

        <div className="flex gap-2">
          {refund >= 0 && engine && (
            <button onClick={() => { onSell?.(); onClose(); }} className="cartoon-btn flex-1 py-2 bg-[#ff6b6b] text-white text-[12px] font-extrabold">出售 · 回收 💰 {refund}</button>
          )}
          <button onClick={onClose} className="cartoon-btn flex-1 py-2 bg-white text-[#4a3525] text-[12px] font-extrabold">关闭</button>
        </div>
        <div className="text-[9px] text-[#9c8873] mt-1 text-center">
          当前金币 💰 {gold}{u.config.rarity === 'SSR' ? ' · 灵梦绝对不可出售' : ' · 出售返还基础价值 60%'}
        </div>
      </div>
    </div>
  );
};
