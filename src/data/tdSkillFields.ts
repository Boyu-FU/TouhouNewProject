// 自动生成：从 master data/game_data.json 提取 TD 机制字段（cadence/shape/selector/cap 等）
// 同步日期 2026-12-08。key=技能id，value=TD 字段覆盖。
import type { SkillParams } from '@/types';

export const TD_SKILL_FIELDS: Record<string, Partial<SkillParams>> = {
 "dream_seal": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "money_grab": {
  "capPerWave": 45,
  "value": 5
 },
 "arcane_bomb": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2,
  "radius": 45,
  "duration": 4
 },
 "knife_barrage": {
  "shape": "line",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "miracle_shot": {
  "capPerWave": 45,
  "value": 8
 },
 "money_burst": {
  "capPerWave": 45,
  "multiplier": 3,
  "radius": 120,
  "value": 20
 },
 "fast_gust": {
  "shape": "line",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "seven_magic_circle": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 5,
  "kind": "magic",
  "radius": 9999
 },
 "elemental_meteor": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 7,
  "kind": "magic",
  "radius": 9999
 },
 "r_hong_mei_ling_s1": {
  "cadence": 3,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_hong_mei_ling_s3": {
  "shape": "fan",
  "selector": "slowed",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_leti_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_leti_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_cirno_s1": {
  "cadence": 4,
  "shape": "fan",
  "selector": "slowed",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_cirno_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_remilia_s1": {
  "cadence": 3,
  "multiplier": 1.2,
  "kind": "magic"
 },
 "sr_remilia_s3": {
  "shape": "circle",
  "selector": "strongest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_flandre_s1": {
  "cadence": 1,
  "shape": "fan",
  "selector": "densest",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_flandre_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_rumia_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_rumia_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_chen_s1": {
  "cadence": 1,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_chen_s3": {
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_lily_white_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_lily_white_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_lunasa_s1": {
  "cadence": 1,
  "multiplier": 1.2,
  "kind": "physical"
 },
 "r_lunasa_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_yuyuko_s1": {
  "cadence": 3,
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_yuyuko_s3": {
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_yukari_ran_s1": {
  "cadence": 4,
  "multiplier": 1.5,
  "kind": "magic"
 },
 "sr_yukari_ran_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_youki_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_youki_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_tiwanda_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_tiwanda_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_medicine_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_medicine_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_mystia_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_mystia_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_kaguya_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_kaguya_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_eirin_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_eirin_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_mokou_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_mokou_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_aki_shizuha_s1": {
  "cadence": 3,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_aki_shizuha_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_aki_minoriko_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_aki_minoriko_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_keyaki_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_keyaki_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_kanako_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_kanako_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_suwako_s1": {
  "cadence": 1,
  "shape": "line",
  "selector": "slowed",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_suwako_s3": {
  "shape": "line",
  "selector": "slowed",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_momiji_s1": {
  "cadence": 1,
  "multiplier": 1.5,
  "kind": "magic"
 },
 "sr_momiji_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_kaen_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_kaen_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_yuugi_s1": {
  "cadence": 3,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_yuugi_s3": {
  "shape": "circle",
  "selector": "strongest",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_parsee_s1": {
  "cadence": 1,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_parsee_s3": {
  "shape": "circle",
  "selector": "strongest",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_satori_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_satori_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_koishi_s1": {
  "cadence": 1,
  "multiplier": 1.5,
  "kind": "magic"
 },
 "sr_koishi_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_utsuho_s1": {
  "cadence": 3,
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_utsuho_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_nazrin_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_nazrin_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_kogasa_s1": {
  "cadence": 1,
  "multiplier": 1.2,
  "kind": "physical"
 },
 "r_kogasa_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_ichirin_s1": {
  "cadence": 3,
  "multiplier": 1.2,
  "kind": "physical"
 },
 "r_ichirin_s3": {
  "shape": "circle",
  "selector": "strongest",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_byakuren_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_byakuren_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_mamizou_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_mamizou_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_nue_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_nue_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_kyouko_s1": {
  "cadence": 3,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_kyouko_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_aroma_s1": {
  "cadence": 4,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_aroma_s3": {
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_tohaku_s1": {
  "cadence": 1,
  "shape": "line",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_tohaku_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_miko_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_miko_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_futo_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_futo_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_seija_s1": {
  "cadence": 1,
  "multiplier": 1.5,
  "kind": "magic"
 },
 "sr_seija_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_kagerou_s1": {
  "cadence": 4,
  "shape": "ring",
  "selector": "front",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_kagerou_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_benben_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_benben_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_yatsuhashi_s1": {
  "cadence": 1,
  "multiplier": 1.5,
  "kind": "physical"
 },
 "r_yatsuhashi_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_sukuna_s1": {
  "cadence": 3,
  "multiplier": 1.2,
  "kind": "magic"
 },
 "sr_sukuna_s3": {
  "shape": "circle",
  "selector": "strongest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_seija_kishinjou_s1": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_seija_kishinjou_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_raiko_s1": {
  "cadence": 4,
  "multiplier": 1.5,
  "kind": "magic"
 },
 "sr_raiko_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_seiran_s1": {
  "cadence": 3,
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_seiran_s3": {
  "shape": "line",
  "selector": "lowestHp",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_ringo_s1": {
  "cadence": 3,
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_ringo_s3": {
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_doremy_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "count": 3,
  "multiplier": 0.8,
  "kind": "physical",
  "radius": 70.0
 },
 "r_doremy_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_junko_s1": {
  "cadence": 3,
  "multiplier": 1.5,
  "kind": "magic"
 },
 "sr_junko_s3": {
  "shape": "circle",
  "selector": "lowestHp",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_hecatia_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_hecatia_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_clownpiece_s1": {
  "cadence": 4,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_clownpiece_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "r_orin_s1": {
  "cadence": 4,
  "multiplier": 1.2,
  "kind": "physical"
 },
 "r_orin_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_akyuu_s1": {
  "cadence": 4,
  "multiplier": 1.2,
  "kind": "physical"
 },
 "r_akyuu_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "r_suzu_s1": {
  "cadence": 1,
  "multiplier": 1.2,
  "kind": "physical"
 },
 "r_suzu_s3": {
  "shape": "circle",
  "selector": "front",
  "maxTargets": 3,
  "multiplier": 2.2,
  "kind": "physical",
  "radius": 90
 },
 "sr_yukari_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "front",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_yukari_s3": {
  "shape": "line",
  "selector": "front",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_tenshi_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_tenshi_s3": {
  "shape": "circle",
  "selector": "densest",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 },
 "sr_izayoi_s1": {
  "cadence": 1,
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 6,
  "count": 3,
  "multiplier": 0.8,
  "kind": "magic",
  "radius": 70.0
 },
 "sr_izayoi_s3": {
  "shape": "circle",
  "selector": "slowed",
  "maxTargets": 6,
  "multiplier": 3,
  "kind": "magic",
  "radius": 9999
 }
};
