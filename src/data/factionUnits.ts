// ============================================================
// factionUnits.ts —— 10 势力 × (3R + 3SR) = 60 张卡
// 所有卡 id 需与 coreUnits.ts 零重名
// ============================================================
import type { UnitConfig } from '@/types';

type RFactory = (id: string, name: string, faction: UnitConfig['faction'], desc: string, s1: string, s3: string) => UnitConfig;
type SRFactory = (id: string, name: string, faction: UnitConfig['faction'], desc: string, s1: string, s3: string, initDouble?: boolean, s2?: string) => UnitConfig;

const makeR: RFactory = (id, name, faction, desc, s1, s3) => ({
  id, name, rarity: 'R', faction, basePrice: 500,
  baseAttack: 28, range: 150, attackSpeed: 1.0,
  skills: [
    { id: `${id}_s1`, name: s1.slice(0, 8), trigger: 'attack', unlockLevel: 1, description: s1 },
    { id: `${id}_s3`, name: s3.slice(0, 8), trigger: 'auto', unlockLevel: 3, description: s3 },
  ],
  desc,
});

const makeSR: SRFactory = (id, name, faction, desc, s1, s3, initDouble = false, s2?) => ({
  id, name, rarity: 'SR', faction, basePrice: 1000,
  baseAttack: 48, range: 170, attackSpeed: 1.0,
  skills: initDouble && s2
    ? [
        { id: `${id}_s1`, name: s1.slice(0, 8), trigger: 'attack', unlockLevel: 1, description: s1 },
        { id: `${id}_s2`, name: s2.slice(0, 8), trigger: 'passive', unlockLevel: 1, description: s2 },
        { id: `${id}_s3`, name: s3.slice(0, 8), trigger: 'ultimate', unlockLevel: 3, description: s3 },
      ]
    : [
        { id: `${id}_s1`, name: s1.slice(0, 8), trigger: 'attack', unlockLevel: 1, description: s1 },
        { id: `${id}_s3`, name: s3.slice(0, 8), trigger: 'ultimate', unlockLevel: 3, description: s3 },
      ],
  desc,
});

// ---- ① 红魔乡 ----
const koumakyou: UnitConfig[] = [
  makeR('r_hong_mei_ling', '红美铃', 'koumakyou', '红魔馆的中国姑娘',
    '气符「猛虎内劲」震荡波眩晕1.2秒', '彩符「极彩台风」范围减速光环'),
  makeR('r_leti', '蕾蒂·霍瓦特洛克', 'koumakyou', '冰之女冬',
    '寒符「延长的冬日」冰锥穿透减速25%', '冬符「花之凋零」对减速目标暴击+35%'),
  makeR('r_cirno', '琪露诺·冰精', 'koumakyou', '最强的冰之妖精',
    '冰符「冰瀑」扇形散射冰弹', '冻符「完美冻结」每6秒冻结范围1.5秒'),
  makeSR('sr_remilia', '蕾米莉亚·斯卡雷特', 'koumakyou', '吸血鬼大小姐',
    '神枪「冈格尼尔之枪」贯穿长枪', '红符「不夜城Red」暴击散射吸血蝙蝠'),
  makeSR('sr_flandre', '芙兰朵露·斯卡雷特', 'koumakyou', '吸血鬼妹妹',
    '禁忌「莱瓦汀」火焰剑横扫', '秘弹「之后就一个人都没有了吗」低血暴击翻倍爆炸'),
  makeSR('sr_rumia', '露米娅', 'koumakyou', '黑暗的妖怪（初始双技能）',
    '暗符「境界线」降护甲30%', '月符「月光」领域友军暴伤+50%',
    true, '夜符「夜雀」高频暗弹连射'),
];

// ---- ② 妖妖梦 ----
const youyoumu: UnitConfig[] = [
  makeR('r_chen', '橙', 'youyoumu', '式神一',
    '鬼符「青鬼赤鬼」连击回蓝', '式神「橙」每3次攻击召唤分身冲锋'),
  makeR('r_lily_white', '莉莉白', 'youyoumu', '春之妖精',
    '春符「惊喜之春」释放弹幕回友军蓝量', '春风「春之宣告」满蓝大招全队攻速翻倍'),
  makeR('r_lunasa', '露娜萨·普莉兹姆利巴', 'youyoumu', '骚灵提琴手',
    '弦奏「Guarneri del Gesù」音波穿透', '騒符「灵魂噪声」音波命中法术伤+25%'),
  makeSR('sr_yuyuko', '西行寺幽幽子', 'youyoumu', '亡灵公主（初始双技能）',
    '死符「醉生梦死」幽灵蝶追踪', '反魂蝶·八分咲 斩杀触发全屏冥界蝶',
    true, '冥符「黄泉平坂行路」低血斩杀大招'),
  makeSR('sr_yukari_ran', '八云蓝', 'youyoumu', '九尾之狐',
    '式神「前鬼后鬼」召唤式神齐射', '幻神「饭纲权现降临」满蓝大招16道激光柱'),
  makeSR('sr_youki', '魂魄妖忌', 'youyoumu', '妖梦之祖父',
    '剑技「樱花闪闪」物理暴击斩击', '幽明「六道剑气」友军放技时免费全屏剑气'),
];

// ---- ③ 永夜抄 ----
const eiyashou: UnitConfig[] = [
  makeR('r_tiwanda', '因幡帝', 'eiyashou', '幸运的兔子',
    '兔符「开运大纹」攻击爆金币降抗', '借符「大穴牟迟様の药」全队毒溅射'),
  makeR('r_medicine', '梅蒂欣·梅兰可莉', 'eiyashou', '毒之妖精',
    '毒符「神经之毒」毒雾掉血+减速20%', '雾符「毒气花园」中毒死亡扩散剧毒云'),
  makeR('r_mystia', '米斯蒂娅·萝蕾拉', 'eiyashou', '夜雀',
    '声符「枭的夜鸣声」致盲减速', '蛾符「天蛾的蛊道」削弱法抗40%'),
  makeSR('sr_kaguya', '蓬莱山辉夜', 'eiyashou', '月球公主',
    '难题「龙颈之玉」五色元素弹', '永夜返-世开 大招击退定身2秒'),
  makeSR('sr_eirin', '八意永琳', 'eiyashou', '月之药师（初始双技能）',
    '药符「壶中的大银河」剧毒星河瓶', '秘术「天文密葬法」每层DOT+15%最终伤',
    true, '天咒「阿波罗13」高爆星辰箭矢'),
  makeSR('sr_mokou', '藤原妹红', 'eiyashou', '不老不死',
    '火符「火神之光」燃烧DOT', '不死鸟重生 每10秒全屏凤翼天翔点燃'),
];

// ---- ④ 风神录 ----
const fuujinroku: UnitConfig[] = [
  makeR('r_aki_shizuha', '秋静叶', 'fuujinroku', '红叶女神',
    '叶符「狂舞的落叶」红叶刀片多目标', '秋符「秋季的天空」击杀额外+15金币'),
  makeR('r_aki_minoriko', '秋穰子', 'fuujinroku', '丰收女神',
    '丰符「オヲトシハーベスター」丰收谷物爆炸', '实符「蔓延的丰收」每波按金币利息'),
  makeR('r_keyaki', '键山雏', 'fuujinroku', '厄运之神',
    '厄符「Bad Fortune」吸收厄运转黑弹', '创符「痛苦之流」诅咒范围技伤+30%'),
  makeSR('sr_kanako', '八坂神奈子', 'fuujinroku', '风神（初始双技能）',
    '神祭「扩展御柱」御柱砸击范围', 'Mountain of Faith 大招4御柱砸四角落金币',
    true, '天流「お天水の奇跡」全队攻击光环+20%'),
  makeSR('sr_suwako', '泄矢诹访子', 'fuujinroku', '土著神',
    '土着神「手长足长大人」铁环禁锢1.5秒', '源符「厌川的翡翠」大青蛙吞怪双倍金币'),
  makeSR('sr_momiji', '犬走椛', 'fuujinroku', '天狗',
    '狗符「狂犬断咬」高速连斩击退', '山窝「Expellee\'s Canaan」守护友军暴击+25%'),
];

// ---- ⑤ 地灵殿 ----
const chireiden: UnitConfig[] = [
  makeR('r_kaen', '火焰猫燐', 'chireiden', '地灵殿地狱猫',
    '猫符「猫的步伐」高攻速怨灵火球', '咒精「怨灵凭依妖精」死亡爆炸溅射80%'),
  makeR('r_yuugi', '星熊勇仪', 'chireiden', '鬼之四天王',
    '鬼符「怪力乱神」重拳震地破甲', '四天王奥义「三步必杀」每3击必暴击300%'),
  makeR('r_parsee', '水桥帕露西', 'chireiden', '嫉妒之妖',
    '嫉妒「绿眼怪兽」血越高伤越高', '丑时参拜「七日七夜」全场减速20%'),
  makeSR('sr_satori', '古明地觉', 'chireiden', '读心（初始双技能）',
    '想起「恐怖催眠术」心形精神混乱', '想起「波与粒的境界」大招全屏心形弹幕雨',
    true, '脑符「脑指纹」复制友军普攻特效'),
  makeSR('sr_koishi', '古明地恋', 'chireiden', '无意识',
    '本能「本我的解放」全图玫瑰弹幕', '地底蔷薇 攻速+60%暴击荆棘穿刺'),
  makeSR('sr_utsuho', '灵乌路空', 'chireiden', '核能乌鸦',
    '核热「核反应失控」蓄力核能火球', '地狱极乐熔毁 大招引爆小型太阳AOE'),
];

// ---- ⑥ 星莲船 ----
const seirensen: UnitConfig[] = [
  makeR('r_nazrin', '娜兹玲', 'seirensen', '探宝老鼠',
    '棒符「忙碌的探知棒」激光扫面', '宝塔「Greatest Treasure」全队攻击+15%'),
  makeR('r_kogasa', '多多良小伞', 'seirensen', '唐伞妖怪',
    '大轮「唐伞有效」旋转弹开减速', '惊符「惊吓大作」吓减防35%'),
  makeR('r_ichirin', '云居一轮', 'seirensen', '一轮与云山',
    '铁拳「问答无用妖怪拳」云山巨拳晕眩', '拳符「天网沙袋」攻速翻倍飞仓+2'),
  makeSR('sr_byakuren', '圣白莲', 'seirensen', '魔法使（初始双技能）',
    '魔法「紫云之兆」神圣法球穿透', '飞钵传说 大招召唤巨型飞钵碾压',
    true, '大魔法「魔神复诵」全队技伤+30%'),
  makeSR('sr_mamizou', '寅丸星', 'seirensen', '星',
    '宝塔「Radiant Treasure」金色激光束', '光符「正义的威光」激光溅金色弹幕'),
  makeSR('sr_nue', '封兽鵺', 'seirensen', '正体不明',
    '正体不明「紫镜」蛇形暗影高暴击', '平安京的恶梦 异常状态持续时间翻倍'),
];

// ---- ⑦ 神灵庙 ----
const shinreibyou: UnitConfig[] = [
  makeR('r_kyouko', '幽谷响子', 'shinreibyou', '山彦',
    '响符「山谷回声」墙壁反弹3次', '山彦「Amplify Echo」友军CD-15%'),
  makeR('r_aroma', '宫古芳香', 'shinreibyou', '僵尸',
    '毒爪「不死杀人鬼」近战剧毒减速', '欲符「赚钱欲灵招来」吞噬残血永久加攻'),
  makeR('r_tohaku', '苏我屠自古', 'shinreibyou', '亡灵',
    '雷矢「元兴寺的旋风」落雷连锁电击', '怨灵「入鹿之雷」35%麻痹1秒'),
  makeSR('sr_miko', '丰聪耳神子', 'shinreibyou', '道士（初始双技能）',
    '仙符「日出之处的道士」七星剑光', '承诏必慎 大招+叠5层神灵',
    true, '光符「救世观音的怀光」技速+25%'),
  makeSR('sr_futo', '物部布都', 'shinreibyou', '邪道士',
    '风符「三轮的皿风暴」风盘弹幕', '炎符「太乙真火」盘子引爆业火AOE'),
  makeSR('sr_seija', '霍青娥', 'shinreibyou', '邪教徒',
    '邪符「养小鬼」召唤僵尸', '道符「TAO胎动」友军放技时追加邪灵弹'),
];

// ---- ⑧ 辉针城 ----
const kishinjou: UnitConfig[] = [
  makeR('r_kagerou', '今泉影狼', 'kishinjou', '狼人',
    '狼符「星环嚎叫」高速狼爪流血', '天狼「高速扑击」对Boss暴伤+80%'),
  makeR('r_benben', '九十九弁弁', 'kishinjou', '弁',
    '琴符「诸行无常的琴声」五线谱减速', '响符「Charged Cry」与八桥同场攻速+50%'),
  makeR('r_yatsuhashi', '九十九八桥', 'kishinjou', '八桥',
    '鼓符「激昂的太鼓」声波范围伤害', '怨灵「耳无芳一」声波命中护甲-35%'),
  makeSR('sr_sukuna', '少名针妙丸', 'kishinjou', '小人（初始双技能）',
    '小槌「你给我变大吧」万宝槌重砸', '进击的小人 大招地震Boss百分比血伤',
    true, '妖剑「辉针剑」高频光剑斩击'),
  makeSR('sr_seija_kishinjou', '鬼人正邪', 'kishinjou', '逆袭',
    '逆符「天下翻覆」无视50%防御', '逆弓「天壤梦弓」血越伤越高'),
  makeSR('sr_raiko', '堀川雷鼓', 'kishinjou', '鼓',
    '雷符「愤怒的雷电太鼓」高频落雷', 'Pristine Beat 大招全屏落雷击晕3秒'),
];

// ---- ⑨ 绀珠传 ----
const kanjuden: UnitConfig[] = [
  makeR('r_seiran', '清兰', 'kanjuden', '兔子',
    '弹符「鹰已击中」优先狙击低血', '枪符「Lunatic Gun」4击爆发5发散射'),
  makeR('r_ringo', '铃瑚', 'kanjuden', '团子兔子',
    '兔符「草莓团子」范围溅射', '月见「九月的满月」斩杀后全队+20%攻击'),
  makeR('r_doremy', '哆来咪·苏伊特', 'kanjuden', '梦魔',
    '梦符「绯红色的噩梦」昏睡减速35%', '月符「绀色的狂梦」噩梦中斩杀+5%'),
  makeSR('sr_junko', '纯狐', 'kanjuden', '纯粹者（初始双技能）',
    '掌上的纯光 纯粹光束穿透', '纯粹的狂气 斩杀永久叠攻击',
    true, '杀意的百合 高密度纯粹弹幕'),
  makeSR('sr_hecatia', '赫卡提亚·拉碧斯拉祖利', 'kanjuden', '异界神',
    '异界「逢魔之刻」三颗星球环绕碾压', 'Trinitarian Rhapsody 大招三星坠落毁灭'),
  makeSR('sr_clownpiece', '克劳恩皮丝', 'kanjuden', '地狱妖精',
    '狱符「地狱之蚀」火炬射线灼烧', 'Striped Abyss 狂气自相残杀降双抗'),
];

// ---- ⑩ 隙间之里（中立补充 R/SR） ----
const sukima_neutral_extra: UnitConfig[] = [
  makeR('r_orin', '森近霖之助', 'sukima_neutral', '道具鉴定',
    '道具鉴定 全队基础攻击暴击微升', '草薙之剑 每8秒贯穿全屏剑光'),
  makeR('r_akyuu', '稗田阿求', 'sukima_neutral', '求闻史纪',
    '求闻史纪 战斗越久经验金币加成越高', '转生之忆 加速核心击杀升级'),
  makeR('r_suzu', '本居小铃', 'sukima_neutral', '妖魔书',
    '妖魔书解读 随机元素弹幕', '百鬼夜行绘卷 友军升3星时全屏清杂'),
  makeSR('sr_yukari', '八云紫', 'sukima_neutral', '隙间（初始双技能）',
    '境符「四重结界」穿透空间激光', '深弹幕结界 大招全屏隙间弹幕雨',
    true, '罔两「直与曲的梦」开启隙间传怪物回起点'),
  makeSR('sr_tenshi', '伊吹萃香', 'sukima_neutral', '萃香（初始双技能）',
    '萃符「户隐山之投」巨岩砸晕', '百万鬼夜行 大招分裂迷你萃香冲锋',
    true, '鬼气「濛濛迷雾」全图怪物永久减速15%'),
  makeSR('sr_izayoi', '茨木华扇', 'sukima_neutral', '鬼',
    '龙符「Dragon\'s Growl」黄龙咆哮直线', '猿手「傲慢的枷锁」锁链捆Boss+40%伤'),
];

export const FACTION_RSRS: Record<string, UnitConfig[]> = {
  koumakyou, youyoumu, eiyashou, fuujinroku, chireiden,
  seirensen, shinreibyou, kishinjou, kanjuden, sukima_neutral: sukima_neutral_extra,
};

/** 展开后的 60 张 R/SR 数组 */
export const ALL_FACTION_RSRS: UnitConfig[] = Object.values(FACTION_RSRS).flat();

/** 每个势力恰好 6 张（3R+3SR），供 7 羁绊认证使用 */
export const FACTION_UNIT_COUNT = 6;
