import { writeFileSync } from 'node:fs';
import { ALL_CORE_UNITS } from '../src/data/coreUnits';
import { ALL_FACTION_RSRS } from '../src/data/factionUnits';
import { SKILL_PARAMS, attachSkillParams } from '../src/data/skillEffects';
import { ENEMY_CONFIGS, ALL_WAVES } from '../src/data/waves';
import { SYNERGY_CONFIGS } from '../src/data/synergies';
import { PORTRAIT_MANIFEST } from '../src/data/portraits';
import { FACTION_NAMES } from '../src/types';

const units = [...ALL_CORE_UNITS, ...ALL_FACTION_RSRS];
attachSkillParams(units);

const data = {
  units,
  skill_params: SKILL_PARAMS,
  enemies: ENEMY_CONFIGS,
  waves: ALL_WAVES,
  synergies: SYNERGY_CONFIGS,
  portraits: PORTRAIT_MANIFEST,
  faction_names: FACTION_NAMES,
};

const out = process.argv[2] ?? 'godot_data.json';
writeFileSync(out, JSON.stringify(data, null, 1), 'utf8');
console.log(`exported ${units.length} units, ${ALL_WAVES.length} waves -> ${out}`);
