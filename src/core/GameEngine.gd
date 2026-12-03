extends Node
class_name GameEngine
## 纯逻辑引擎：移植自旧工程 src/engine/*.ts（无渲染、无 UI 依赖）
## 数值基线：docs/design/optimization-v3.8.md

signal changed
signal toast(message: String)
signal banner(message: String)
signal game_over(win: bool, wave: int, stats: Dictionary)
signal core_replace_requested(config: Dictionary)

const SEAL_COSTS: Dictionary = {0: 1500, 2: 3000, 6: 5000, 8: 8000}
const SHOP_LEVEL_COSTS: Array[int] = [0, 300, 600, 1000, 1500]
const SR_CHANCES: Array[float] = [0.12, 0.22, 0.35, 0.50, 0.65]
const KILL_THRESHOLDS: Array[int] = [6, 15, 28, 45, 66, 91, 120, 153, 190]
const N_STACK_MAX: int = 10
const MAX_MP: float = 100.0

var gold: int = 300
var wave: int = 0
var wave_active: bool = false
var countdown: float = 4.0
var wave_time: float = 0.0
var elapsed: float = 0.0
var speed: int = 1
var paused: bool = false
var ended: bool = false
var auto_next: bool = true
var mute: bool = false

var grid: Array[Dictionary] = []
var bag_items: Array[Dictionary] = []
var bag_unlocked: int = 6
var enemies: Array[Dictionary] = []
var projectiles: Array[Dictionary] = []
var summons: Array[Dictionary] = []
var vfx: Array[Dictionary] = []

var shop_slots: Array = []
var shop_level: int = 1
var active_factions: Array[String] = []
var refresh_cost: int = 50
var upgrade_locked: bool = false
var pity_target: String = ""
var pity_fail: int = 0
var seen_ids: Dictionary = {}
var maxed_n_ids: Dictionary = {}
var pending_replace: Dictionary = {}
var spawn_queue: Array[Dictionary] = []

var team_kill_xp: int = 0
var next_uid: int = 1
var next_event: int = 1
var triggered_events: Dictionary = {}
var barrier_until: float = 0.0
var time_stop_cd: float = 0.0
var seven_cd: float = 0.0

var synergy_counts: Dictionary = {}
var synergy_tiers: Dictionary = {}
var neutral_members: int = 0
var profile: Dictionary = {}
var profile_dirty: bool = true

var stats: Dictionary = {
	"kills": 0, "leaks": 0, "effective_damage": 0.0,
	"control_seconds": 0.0, "support_value": 0.0, "extra_gold": 0, "mvp": "",
}

func _ready() -> void:
	GameData.load_data()

func start() -> void:
	grid.clear()
	for i in range(9):
		grid.append({
			"index": i, "unlocked": i != 0 and i != 2 and i != 6 and i != 8,
			"cost": SEAL_COSTS.get(i, 0), "unit": null,
		})
	var reimu: Dictionary = _make_unit(GameData.unit("ssr_reimu"), 4)
	grid[4]["unit"] = reimu
	bag_items.clear()
	enemies.clear()
	projectiles.clear()
	summons.clear()
	vfx.clear()
	active_factions = ["sukima_neutral"]
	var pool: Array[String] = []
	for f in GameData.FACTION_ORDER:
		if f != "sukima_neutral":
			pool.append(f)
	for _i in range(4):
		var idx: int = randi() % pool.size()
		active_factions.append(pool[idx])
		pool.remove_at(idx)
	shop_slots = []
	_roll_shop(false)
	refresh_synergy()
	_build_profile()
	changed.emit()

# ------------------------------------------------------------------
# 单位与背包
# ------------------------------------------------------------------
func _make_unit(cfg: Dictionary, cell: int) -> Dictionary:
	var rarity: String = cfg.get("rarity", "N_STACK")
	var u: Dictionary = {
		"uid": next_uid, "id": cfg.get("id", ""), "cfg": cfg,
		"level": 1, "stacks": 1 if rarity == "N_STACK" else 0,
		"kills": 0, "next_at": 0, "mp": 0.0, "grid": cell,
		"cd": 0.0, "auto_cd": 2.0, "ult_mode": "auto",
		"priority": "front", "bonus_atk": 0.0, "spell_stacks": 0.0,
	}
	next_uid += 1
	if rarity == "N_UPGRADE" or rarity == "SSR":
		u["next_at"] = _next_threshold(rarity, 1)
	return u

func _next_threshold(rarity: String, level: int) -> int:
	if rarity == "SSR":
		return 5 + 5 * level
	if rarity == "N_UPGRADE":
		return KILL_THRESHOLDS[clampi(level - 1, 0, KILL_THRESHOLDS.size() - 1)]
	return 0

func current_attack(u: Dictionary) -> int:
	var cfg: Dictionary = u["cfg"]
	var atk: float = float(cfg.get("baseAttack", 0))
	var rarity: String = cfg.get("rarity", "")
	match rarity:
		"R", "SR":
			if u["level"] == 2:
				atk *= 2.1
			elif u["level"] >= 3:
				atk *= 4.6
		"N_STACK":
			atk *= 1.0 + 0.16 * (int(u["stacks"]) - 1)
		"N_UPGRADE":
			atk *= 1.0 + 0.14 * (int(u["level"]) - 1)
		"SSR":
			atk *= 1.0 + 0.10 * (int(u["level"]) - 1)
	return int(round(atk))

func sell_value(u: Dictionary) -> int:
	var cfg: Dictionary = u["cfg"]
	var rarity: String = cfg.get("rarity", "")
	var value: float = float(cfg.get("basePrice", 100))
	if rarity == "R" or rarity == "SR":
		value *= pow(3.0, float(u["level"]) - 1)
	elif rarity == "N_STACK":
		value *= float(u["stacks"])
	elif rarity == "N_UPGRADE" or rarity == "SSR":
		value *= 1.0 + 0.14 * float(u["level"] - 1)
	return int(value * 0.6)

func can_place(cell_index: int, u: Dictionary) -> bool:
	var cell: Dictionary = grid[cell_index]
	if not cell["unlocked"] or cell["unit"] != null:
		return false
	var rarity: String = u["cfg"].get("rarity", "")
	if cell_index == 4:
		return rarity == "SSR" or rarity == "N_UPGRADE"
	return rarity != "SSR" and rarity != "N_UPGRADE"

func deploy(bag_index: int, cell_index: int) -> bool:
	if bag_index < 0 or bag_index >= bag_items.size():
		return false
	if not can_place(cell_index, bag_items[bag_index]):
		toast.emit("该阵眼无法部署此单位")
		return false
	var u: Dictionary = bag_items[bag_index]
	grid[cell_index]["unit"] = u
	u["grid"] = cell_index
	bag_items.remove_at(bag_index)
	_try_three_star(u)
	refresh_synergy()
	changed.emit()
	return true

func sell_cell(cell_index: int) -> bool:
	var cell: Dictionary = grid[cell_index]
	var u: Variant = cell["unit"]
	if u == null or u["cfg"].get("rarity") == "SSR":
		return false
	add_gold(sell_value(u))
	cell["unit"] = null
	refresh_synergy()
	changed.emit()
	return true

func sell_bag(index: int) -> bool:
	if index < 0 or index >= bag_items.size():
		return false
	add_gold(sell_value(bag_items[index]))
	bag_items.remove_at(index)
	changed.emit()
	return true

func unlock_seal(cell_index: int) -> bool:
	var cell: Dictionary = grid[cell_index]
	var cost: int = int(cell.get("cost", 0))
	if cell["unlocked"] or cost <= 0 or gold < cost:
		toast.emit("金币不足或阵眼已开启")
		return false
	add_gold(-cost)
	cell["unlocked"] = true
	banner.emit("封印解除！阵眼 %d 已开启" % (cell_index + 1))
	changed.emit()
	return true

func expand_bag() -> bool:
	if bag_unlocked >= 8:
		return false
	var cost: int = 3000 if bag_unlocked == 6 else 6000
	if gold < cost:
		toast.emit("背包扩容需要 %dG" % cost)
		return false
	add_gold(-cost)
	bag_unlocked += 1
	changed.emit()
	return true

func add_gold(amount: int) -> void:
	gold = maxi(0, gold + amount)
	profile_dirty = true
	changed.emit()

func _try_three_star(incoming: Dictionary) -> void:
	var cfg: Dictionary = incoming["cfg"]
	var rarity: String = cfg.get("rarity", "")
	if rarity != "R" and rarity != "SR":
		return
	var same: Array[Dictionary] = []
	for b in bag_items:
		if b["id"] == cfg["id"] and b["level"] < 3:
			same.append(b)
	for c in grid:
		var u: Variant = c["unit"]
		if u != null and u["id"] == cfg["id"] and u["level"] < 3:
			same.append(u)
	same.append(incoming)
	var uid: int = int(incoming["uid"])
	var l1: Array[Dictionary] = []
	var l2: Array[Dictionary] = []
	for u in same:
		if u["level"] == 1:
			l1.append(u)
		elif u["level"] == 2:
			l2.append(u)
	var target_level: int = 0
	var sacrifices: Array[Dictionary] = []
	if incoming["level"] == 1 and l1.size() >= 3:
		target_level = 2
		for u in l1:
			if int(u["uid"]) != uid and sacrifices.size() < 2:
				sacrifices.append(u)
		if l2.size() >= 2:
			target_level = 3
			for u in l2:
				if sacrifices.size() < 4:
					sacrifices.append(u)
	elif incoming["level"] == 2 and l2.size() >= 3:
		target_level = 3
		for u in l2:
			if int(u["uid"]) != uid and sacrifices.size() < 2:
				sacrifices.append(u)
	if target_level == 0 or sacrifices.is_empty():
		return
	var survivor_cell: int = -1
	for s in sacrifices:
		var sid: int = int(s["uid"])
		for i in range(bag_items.size()):
			if int(bag_items[i]["uid"]) == sid:
				bag_items.remove_at(i)
				break
		for c in grid:
			var u: Variant = c["unit"]
			if u != null and int(u["uid"]) == sid:
				if survivor_cell < 0:
					survivor_cell = int(c["index"])
				c["unit"] = null
				break
	incoming["level"] = target_level
	if survivor_cell >= 0 and survivor_cell != incoming["grid"]:
		grid[survivor_cell]["unit"] = incoming
		if incoming["grid"] >= 0:
			grid[incoming["grid"]]["unit"] = null
		incoming["grid"] = survivor_cell
	_add_vfx("ultimate", GameData.grid_center(incoming["grid"]), GameData.color_for_rarity(rarity), 34.0)
	banner.emit("★ %s 升至 %d 星" % [cfg.get("name", ""), target_level])

func _stack_n(cfg: Dictionary) -> Dictionary:
	var target: Dictionary = {}
	for c in grid:
		var u: Variant = c["unit"]
		if u != null and u["id"] == cfg["id"] and u["stacks"] < N_STACK_MAX:
			target = u
			break
	if target.is_empty():
		for b in bag_items:
			if b["id"] == cfg["id"] and b["stacks"] < N_STACK_MAX:
				target = b
				break
	if not target.is_empty():
		target["stacks"] += 1
		if target["stacks"] >= N_STACK_MAX:
			maxed_n_ids[cfg["id"]] = true
	return target

# ------------------------------------------------------------------
# 商店
# ------------------------------------------------------------------
func _roll_shop(paid: bool) -> void:
	var faction_pool: Array[Dictionary] = []
	for f in active_factions:
		for u in GameData.unit_list:
			if u.get("faction") == f and (u.get("rarity") == "R" or u.get("rarity") == "SR"):
				faction_pool.append(u)
	var n_pool: Array[Dictionary] = []
	for u in GameData.unit_list:
		var r: String = u.get("rarity", "")
		if r == "N_STACK" and not maxed_n_ids.has(u.get("id")):
			n_pool.append(u)
		elif r == "N_UPGRADE" and not upgrade_locked:
			n_pool.append(u)
	var slots: Array = []
	if not n_pool.is_empty():
		if not upgrade_locked and randf() < 0.5:
			var ups: Array[Dictionary] = []
			for u in n_pool:
				if u.get("rarity") == "N_UPGRADE":
					ups.append(u)
			slots.append((ups if not ups.is_empty() else n_pool)[randi() % (ups.size() if not ups.is_empty() else n_pool.size())])
		else:
			slots.append(n_pool[randi() % n_pool.size()])
	elif not faction_pool.is_empty():
		slots.append(faction_pool[randi() % faction_pool.size()])
	else:
		slots.append(null)
	for _i in range(2):
		if faction_pool.is_empty():
			slots.append(null)
			continue
		var sr_chance: float = SR_CHANCES[clampi(shop_level - 1, 0, 4)]
		var want_sr: bool = randf() < sr_chance
		var subset: Array[Dictionary] = []
		for u in faction_pool:
			if (u.get("rarity") == "SR") == want_sr:
				subset.append(u)
		if subset.is_empty():
			subset = faction_pool
		slots.append(subset[randi() % subset.size()])
	if paid and not pity_target.is_empty() and pity_fail >= 6:
		for i in range(slots.size()):
			var s: Variant = slots[i]
			if s != null and (s.get("rarity") == "R" or s.get("rarity") == "SR"):
				slots[i] = GameData.unit(pity_target)
				pity_fail = 0
				banner.emit("追求保底：%s" % GameData.unit(pity_target).get("name", ""))
				break
	if paid and not pity_target.is_empty():
		var found: bool = false
		for s in slots:
			if s != null and s.get("id") == pity_target:
				found = true
		if found:
			pity_fail = 0
		else:
			pity_fail += 1
	for s in slots:
		if s != null:
			seen_ids[s.get("id", "")] = true
	shop_slots = slots
	changed.emit()

func refresh_shop() -> bool:
	if gold < refresh_cost:
		toast.emit("刷新需要 %dG" % refresh_cost)
		return false
	add_gold(-refresh_cost)
	refresh_cost += 25
	_roll_shop(true)
	return true

func upgrade_shop() -> bool:
	if shop_level >= 5:
		return false
	var cost: int = SHOP_LEVEL_COSTS[shop_level]
	if gold < cost:
		toast.emit("商店升级需要 %dG" % cost)
		return false
	add_gold(-cost)
	shop_level += 1
	changed.emit()
	return true

func set_pity_target(id: String) -> bool:
	var cfg: Dictionary = GameData.unit(id)
	if cfg.is_empty() or not seen_ids.has(id):
		toast.emit("追求目标需先出现在商店")
		return false
	var r: String = cfg.get("rarity", "")
	if r != "R" and r != "SR":
		return false
	pity_target = id
	pity_fail = 0
	toast.emit("已锁定追求目标：%s" % cfg.get("name", ""))
	changed.emit()
	return true

func buy_card(index: int) -> bool:
	if index < 0 or index >= shop_slots.size():
		return false
	var cfg: Variant = shop_slots[index]
	if cfg == null:
		return false
	var rarity: String = cfg.get("rarity", "")
	if gold < int(cfg.get("basePrice", 0)):
		toast.emit("金币不足")
		return false
	seen_ids[cfg.get("id", "")] = true
	if rarity == "N_UPGRADE":
		if upgrade_locked:
			return false
		add_gold(-int(cfg["basePrice"]))
		upgrade_locked = true
		for i in range(shop_slots.size()):
			var s: Variant = shop_slots[i]
			if s != null and s.get("rarity") == "N_UPGRADE":
				shop_slots[i] = null
		pending_replace = cfg.duplicate()
		core_replace_requested.emit(cfg)
		changed.emit()
		return true
	if rarity == "N_STACK":
		var target: Dictionary = _stack_n(cfg)
		if target.is_empty() and bag_items.size() >= bag_unlocked:
			toast.emit("背包已满")
			return false
		add_gold(-int(cfg["basePrice"]))
		if target.is_empty():
			bag_items.append(_make_unit(cfg, -1))
		shop_slots[index] = null
		changed.emit()
		return true
	var bag_full: bool = bag_items.size() >= bag_unlocked
	var inst: Dictionary = _make_unit(cfg, -1)
	_try_three_star(inst)
	if int(inst["level"]) == 1 and bag_full:
		toast.emit("背包已满")
		return false
	if int(inst["level"]) == 1:
		bag_items.append(inst)
	add_gold(-int(cfg["basePrice"]))
	shop_slots[index] = null
	refresh_synergy()
	changed.emit()
	return true

func confirm_replace() -> bool:
	if pending_replace.is_empty():
		return false
	var old: Variant = grid[4]["unit"]
	var carried: int = team_kill_xp
	if old != null and old["cfg"].get("rarity") == "N_UPGRADE":
		carried = maxi(int(old.get("kills", 0)), team_kill_xp)
	var u: Dictionary = _make_unit(pending_replace, 4)
	grid[4]["unit"] = u
	u["kills"] = carried
	u["level"] = 1
	for t in KILL_THRESHOLDS:
		if carried >= t:
			u["level"] += 1
		else:
			break
	u["next_at"] = _next_threshold("N_UPGRADE", int(u["level"]))
	pending_replace = {}
	refresh_synergy()
	banner.emit("核心替换为 %s（继承 %d 击杀经验）" % [u["cfg"].get("name", ""), carried])
	changed.emit()
	return true

func cancel_replace() -> void:
	pending_replace = {}
	changed.emit()

# ------------------------------------------------------------------
# 羁绊与战斗属性
# ------------------------------------------------------------------
func refresh_synergy() -> void:
	var counts: Dictionary = {}
	var three: Dictionary = {}
	var seen: Dictionary = {}
	for f in GameData.FACTION_ORDER:
		counts[f] = 0
		three[f] = 0
		seen[f] = {}
	var core_u: Variant = grid[4]["unit"] if grid.size() > 4 else null
	var core_faction: String = ""
	if core_u != null and core_u["cfg"].get("rarity") == "N_UPGRADE":
		core_faction = core_u["cfg"].get("faction", "")
	for i in range(9):
		var u: Variant = grid[i]["unit"]
		if u == null:
			continue
		var cfg: Dictionary = u["cfg"]
		var r: String = cfg.get("rarity", "")
		var valid: bool = r == "SSR" or (r == "N_UPGRADE" and i == 4) or ((r == "R" or r == "SR") and int(u["level"]) >= 3)
		if not valid:
			continue
		var f: String = cfg.get("faction", "")
		if seen[f].has(cfg.get("id", "")):
			continue
		seen[f][cfg.get("id", "")] = true
		counts[f] = int(counts[f]) + 1
		if (r == "R" or r == "SR") and int(u["level"]) >= 3 and i != 4:
			three[f] = int(three[f]) + 1
	var neutral: int = 0
	if core_u != null and core_u["cfg"].get("id") == "ssr_reimu":
		neutral += 1
	for i in range(9):
		if i == 4:
			continue
		var u: Variant = grid[i]["unit"]
		if u == null:
			continue
		var cfg: Dictionary = u["cfg"]
		if cfg.get("faction") == "sukima_neutral" and (cfg.get("rarity") == "R" or cfg.get("rarity") == "SR") and int(u["level"]) >= 3:
			var key: String = "n_" + String(cfg.get("id", ""))
			if not seen["sukima_neutral"].has(key):
				seen["sukima_neutral"][key] = true
				neutral += 1
	neutral = mini(neutral, 3)
	if neutral >= 1:
		var best_f: String = ""
		var best_n: int = 0
		for f in GameData.FACTION_ORDER:
			if f == "sukima_neutral":
				continue
			if int(counts[f]) > best_n:
				best_n = int(counts[f])
				best_f = f
		if best_f != "":
			counts[best_f] = mini(int(counts[best_f]) + 1, 6)
	if neutral >= 2:
		for f in GameData.FACTION_ORDER:
			if f == "sukima_neutral":
				continue
			if int(counts[f]) > 0:
				counts[f] = mini(int(counts[f]) + 1, 6)
	var tiers: Dictionary = {}
	for f in GameData.FACTION_ORDER:
		tiers[f] = 0
	for f in GameData.FACTION_ORDER:
		if f == "sukima_neutral":
			continue
		if int(three[f]) >= 6 and core_faction == f:
			tiers[f] = 7
		else:
			tiers[f] = _tier_of(int(counts[f]))
	tiers["sukima_neutral"] = _tier_of(neutral)
	synergy_counts = counts
	synergy_tiers = tiers
	neutral_members = neutral
	profile_dirty = true
	changed.emit()

func _tier_of(count: int) -> int:
	if count >= 7:
		return 7
	if count >= 6:
		return 6
	if count >= 4:
		return 4
	if count >= 3:
		return 3
	return 0

func _bonus(tier: int, values: Array[float]) -> float:
	match tier:
		3: return values[0]
		4: return values[1]
		6: return values[2]
		7: return values[3]
	return 0.0

func _build_profile() -> void:
	var t: Dictionary = synergy_tiers
	var has_bonus: bool = t.size() > 0
	var p: Dictionary = {
		"crit_chance": 0.05, "crit_damage": 0.5, "crit_reset": 0.0,
		"attack_mult": 1.0, "attack_speed_mult": 1.0, "damage_mult": 1.0,
		"boss_mult": 1.0, "execute": 0.0, "boss_execute": 0.0,
		"armor_shred": 0.0, "mr_shred": 0.0, "dot_mult": 1.0,
		"mp_regen": 0.0, "spell_per_cast": 0.0, "spell_max": 0.0,
		"projectile_mult": 1.0, "lightning_field": false,
		"time_stop_every": 0.0, "time_stop_duration": 0.0,
		"gold_per_wave": 0.0, "hp_shave": 0.0, "max_hp_damage": 0.0,
		"all_stat": 0.6 if neutral_members >= 3 else 0.0, "seven": [],
	}
	if has_bonus:
		var k: String = "koumakyou"
		var km: int = int(t.get(k, 0))
		p["crit_chance"] += _bonus(km, [0.15, 0.30, 0.50, 0.95])
		p["crit_damage"] += _bonus(km, [0.40, 0.90, 1.80, 1.80])
		if km == 7: p["crit_reset"] = 0.30
		var ym: int = int(t.get("youyoumu", 0))
		p["mp_regen"] += _bonus(ym, [5.0, 12.0, 25.0, 25.0])
		var em: int = int(t.get("eiyashou", 0))
		p["armor_shred"] += _bonus(em, [0.25, 0.45, 0.70, 0.70])
		p["dot_mult"] += _bonus(em, [0.5, 1.2, 2.5, 2.5])
		if em == 7:
			p["time_stop_every"] = 6.0
			p["time_stop_duration"] = 3.0
		var fm: int = int(t.get("fuujinroku", 0))
		p["attack_mult"] += _bonus(fm, [0.25, 0.55, 1.20, 1.20])
		if fm >= 3: p["gold_per_wave"] += 30.0
		if fm == 7: p["damage_mult"] += float(gold) / 1000.0
		var cm: int = int(t.get("chireiden", 0))
		p["attack_speed_mult"] += _bonus(cm, [0.30, 0.70, 1.50, 1.50])
		if cm == 7: p["projectile_mult"] *= 3.0
		var sm: int = int(t.get("seirensen", 0))
		p["damage_mult"] += _bonus(sm, [0.20, 0.45, 1.00, 1.00])
		if sm == 7: p["lightning_field"] = true
		var rm: int = int(t.get("shinreibyou", 0))
		p["spell_per_cast"] = _bonus(rm, [0.03, 0.06, 0.12, 0.12])
		p["spell_max"] = 9999.0 if rm == 7 else _bonus(rm, [30.0, 30.0, 30.0, 30.0])
		var kim: int = int(t.get("kishinjou", 0))
		p["boss_mult"] += _bonus(kim, [0.40, 0.90, 2.00, 2.00])
		if kim == 7:
			p["hp_shave"] = 0.4
			p["max_hp_damage"] = 0.05
		var nm: int = int(t.get("kanjuden", 0))
		p["execute"] = _bonus(nm, [0.12, 0.20, 0.32, 0.50])
		if nm == 7: p["boss_execute"] = 0.25
		for f in GameData.FACTION_ORDER:
			if f == "sukima_neutral":
				continue
			if int(t.get(f, 0)) == 7:
				p["seven"].append(f)
	p["crit_chance"] = minf(float(p["crit_chance"]), 0.65)
	p["crit_damage"] = minf(float(p["crit_damage"]), 1.5)
	p["armor_shred"] = minf(float(p["armor_shred"]), 0.4)
	p["mr_shred"] = clampf(float(p["mr_shred"]), 0.0, 0.25)
	p["execute"] = minf(float(p["execute"]), 0.5)
	p["boss_execute"] = minf(float(p["boss_execute"]), 0.25)
	profile = p
	profile_dirty = false

func get_profile() -> Dictionary:
	if profile_dirty or profile.is_empty():
		_build_profile()
	return profile

# ------------------------------------------------------------------
# 主循环
# ------------------------------------------------------------------
func tick(dt: float) -> void:
	if paused or ended:
		return
	var d: float = dt * float(speed)
	elapsed += d
	var p: Dictionary = get_profile()
	if float(p["time_stop_every"]) > 0.0:
		time_stop_cd -= d
		if time_stop_cd <= 0.0:
			time_stop_cd = float(p["time_stop_every"])
			_add_vfx("timestop", Vector2(240, 180), Color("#8be9fd"), 220.0)
			banner.emit("蓬莱永夜 · 时间停滞")
	_update_spawning(d, p)
	_update_enemies(d)
	_update_towers(d, p)
	_update_summons(d)
	_update_projectiles(d)
	_update_auto_skills(d, p)
	_update_seven(d, p)
	_update_vfx(d)
	_check_wave_end(p)
	if auto_next and not wave_active and not ended and wave < GameData.TOTAL_WAVES:
		countdown -= dt
		if countdown <= 0.0:
			start_next_wave()

func start_next_wave() -> void:
	if wave_active or ended or wave >= GameData.TOTAL_WAVES:
		return
	wave += 1
	wave_active = true
	wave_time = 0.0
	countdown = 4.0
	spawn_queue.clear()
	triggered_events.clear()
	var cfg: Dictionary = GameData.wave_config(wave)
	var t: float = 0.0
	for entry in cfg.get("enemies", []):
		var count: int = int(entry.get("count", 0))
		var interval: float = float(entry.get("interval", 1.0))
		for _i in range(count):
			spawn_queue.append({"at": t, "id": String(entry.get("configId", ""))})
			t += interval
	var boss_id: String = String(cfg.get("bossConfigId", ""))
	if not boss_id.is_empty():
		spawn_queue.append({"at": maxf(t - 1.0, 1.0), "id": boss_id})
	spawn_queue.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["at"]) < float(b["at"]))
	var p: Dictionary = get_profile()
	if bool(p["lightning_field"]):
		_add_vfx("field", Vector2(240, 180), Color("#65d6ad"), 140.0)
	banner.emit("第 %d 波来袭" % wave)
	changed.emit()

func _update_spawning(dt: float, p: Dictionary) -> void:
	if not wave_active:
		return
	wave_time += dt
	while not spawn_queue.is_empty() and float(spawn_queue[0]["at"]) <= wave_time:
		var s: Dictionary = spawn_queue.pop_front()
		if enemies.size() >= GameData.MAX_MONSTERS:
			_finish(false)
			return
		var cfg: Dictionary = GameData.enemy_cfg(String(s["id"]))
		if cfg.is_empty():
			continue
		enemies.append(_make_enemy(cfg, p))

func _make_enemy(cfg: Dictionary, p: Dictionary) -> Dictionary:
	var mult: float = GameData.wave_scale(wave)
	var hp: float = float(cfg.get("baseHp", 100)) * mult
	if float(p["hp_shave"]) > 0.0:
		hp *= 1.0 - float(p["hp_shave"])
	var is_boss: bool = bool(cfg.get("isBoss", false))
	var armor: float = float(cfg.get("baseArmor", 0))
	return {
		"uid": next_uid, "id": String(cfg.get("id", "")), "cfg": cfg,
		"hp": hp, "max_hp": hp, "armor": armor, "mr": float(cfg.get("baseMagicResist", 0)),
		"armor_shred": 0.0, "mr_shred": 0.0, "speed": float(cfg.get("baseSpeed", 50)),
		"progress": 0.0, "pos": GameData.track_pos(0.0),
		"slow": 1.0, "slow_time": 0.0, "dots": {"burn": [], "poison": [], "bleed": []},
		"dot_acc": 0.0, "stun": 0.0, "immune": 0.0, "last_kb": -99.0,
		"last_hit": 0, "is_boss": is_boss, "elite": armor >= 20.0,
		"size": float(cfg.get("size", 12)), "color": GameData.color_from_hex(String(cfg.get("color", "#ffffff"))),
	}

func _control_limits(e: Dictionary) -> Array[float]:
	if e["is_boss"]:
		return [0.85, 0.45, 3.0]
	elif e["elite"]:
		return [0.75, 0.9, 2.0]
	return [0.6, 1.5, 1.0]

func _update_enemies(dt: float) -> void:
	var alive: Array[Dictionary] = []
	for e in enemies:
		if float(e["hp"]) <= 0.0:
			_kill_enemy(e)
			continue
		e["dot_acc"] = float(e["dot_acc"]) + dt
		while float(e["dot_acc"]) >= 0.5:
			e["dot_acc"] = float(e["dot_acc"]) - 0.5
			for channel in ["burn", "poison", "bleed"]:
				var list: Array = e["dots"][channel]
				var keep: Array = []
				var sum: float = 0.0
				var shares: Array = []
				for d in list:
					if float(d["time"]) <= 0.0:
						continue
					var share: float = float(d["dps"]) * 0.5
					sum += share
					shares.append({"uid": int(d["uid"]), "share": share})
					d["time"] = float(d["time"]) - 0.5
					if float(d["time"]) > 0.0:
						keep.append(d)
				e["dots"][channel] = keep
				if sum > 0.0:
					var dealt: float = _damage(e, sum, "true", 0, "", {})
					for s in shares:
						stats["effective_damage"] = float(stats["effective_damage"]) + dealt * float(s["share"]) / sum
		if float(e["immune"]) > 0.0:
			e["immune"] = maxf(0.0, float(e["immune"]) - dt)
		if float(e["stun"]) > 0.0:
			e["stun"] = maxf(0.0, float(e["stun"]) - dt)
			stats["control_seconds"] = float(stats["control_seconds"]) + dt
			if float(e["stun"]) <= 0.0:
				e["immune"] = _control_limits(e)[2]
			alive.append(e)
			continue
		if float(e["slow_time"]) > 0.0:
			e["slow_time"] = maxf(0.0, float(e["slow_time"]) - dt)
			if float(e["slow_time"]) <= 0.0:
				e["slow"] = 1.0
		e["progress"] = float(e["progress"]) + (float(e["speed"]) * float(e["slow"]) / GameData.TRACK_LENGTH) * dt
		if float(e["progress"]) >= 1.0:
			stats["leaks"] = int(stats["leaks"]) + 1
			_finish(false)
			return
		e["pos"] = GameData.track_pos(float(e["progress"]))
		alive.append(e)
	enemies = alive
	changed.emit()

func _damage(e: Dictionary, amount: float, kind: String, source_uid: int, event_id: String, opts: Dictionary) -> float:
	if float(e["hp"]) <= 0.0:
		return 0.0
	var actual: float = amount
	if kind == "physical":
		var p: Dictionary = get_profile()
		var armor: float = maxf(0.0, float(e["armor"]) - float(e["armor_shred"]) - float(p["armor_shred"]))
		actual = amount * 120.0 / (120.0 + armor)
	elif kind == "magic":
		var p2: Dictionary = get_profile()
		var mr: float = clampf(float(e["mr"]) - float(e["mr_shred"]) - float(p2["mr_shred"]), 0.0, 0.95)
		actual = amount * (1.0 - mr)
	actual = maxf(0.0, minf(actual, float(e["hp"])))
	e["hp"] = float(e["hp"]) - actual
	if source_uid > 0:
		e["last_hit"] = source_uid
	stats["effective_damage"] = float(stats["effective_damage"]) + actual
	if actual > 0.0 and event_id != "":
		_add_vfx("hit", e["pos"], Color("#fff0b3"), 3.0)
	return actual

func _kill_enemy(e: Dictionary) -> void:
	if bool(e.get("rewarded", false)):
		return
	e["rewarded"] = true
	var cfg: Dictionary = e["cfg"]
	add_gold(int(cfg.get("goldReward", 10)))
	stats["kills"] = int(stats["kills"]) + 1
	team_kill_xp += 1
	_add_vfx("death", e["pos"], e["color"], float(e["size"]) * 1.6)
	var owner: int = int(e.get("last_hit", 0))
	if owner > 0:
		var u: Dictionary = _find_unit(owner)
		if not u.is_empty() and (u["cfg"].get("rarity") == "N_UPGRADE" or u["cfg"].get("rarity") == "SSR"):
			u["kills"] = int(u["kills"]) + 1
			if int(u["kills"]) >= int(u["next_at"]) and int(u["level"]) < int(u["cfg"].get("maxLevel", 15)):
				u["level"] = int(u["level"]) + 1
				u["next_at"] = _next_threshold(u["cfg"].get("rarity", ""), int(u["level"]))
				_add_vfx("levelup", GameData.grid_center(int(u["grid"])), Color("#f5c842"), 26.0)
				banner.emit("%s 升到 Lv.%d" % [u["cfg"].get("name", ""), u["level"]])
			_apply_skills(u, e, float(u["cfg"].get("baseAttack", 0)), "onKill", "", 0.0)
			refresh_synergy()

func _find_unit(uid: int) -> Dictionary:
	for c in grid:
		var u: Variant = c["unit"]
		if u != null and int(u["uid"]) == uid:
			return u
	return {}

func _apply_dot(e: Dictionary, channel: String, source_uid: int, dps: float, seconds: float) -> void:
	if dps <= 0.0 or seconds <= 0.0:
		return
	var p: Dictionary = get_profile()
	dps *= float(p["dot_mult"])
	var list: Array = e["dots"][channel]
	for d in list:
		if int(d["uid"]) == source_uid:
			d["dps"] = maxf(float(d["dps"]), dps)
			d["time"] = maxf(float(d["time"]), seconds)
			return
	list.append({"uid": source_uid, "dps": dps, "time": seconds})
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["dps"]) > float(b["dps"]))
	if list.size() > 2:
		list.resize(2)
	e["dots"][channel] = list

func _apply_slow(e: Dictionary, factor: float, seconds: float) -> void:
	var limits: Array[float] = _control_limits(e)
	var capped: float = maxf(limits[0], minf(1.0, factor))
	if capped < float(e["slow"]) or float(e["slow_time"]) <= 0.0:
		e["slow"] = capped
		e["slow_time"] = maxf(float(e["slow_time"]), seconds)

func _apply_stun(e: Dictionary, seconds: float) -> void:
	var limits: Array[float] = _control_limits(e)
	if float(e["immune"]) > 0.0 or e["is_boss"]:
		return
	var capped: float = minf(seconds, limits[1])
	e["stun"] = maxf(float(e["stun"]), capped)
	_add_vfx("ice", e["pos"], Color("#8be9fd"), float(e["size"]))

func _pick_target(u: Dictionary, origin: Vector2) -> Dictionary:
	var enemies_in_range: Array[Dictionary] = []
	var range: float = float(u["cfg"].get("range", 120))
	var r2: float = range * range
	for e in enemies:
		if float(e["hp"]) <= 0.0:
			continue
		if origin.distance_squared_to(e["pos"]) <= r2:
			enemies_in_range.append(e)
	if enemies_in_range.is_empty():
		return {}
	var priority: String = String(u.get("priority", "front"))
	enemies_in_range.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		if priority == "strongest":
			return float(a["max_hp"]) > float(b["max_hp"])
		if priority == "lowestHp":
			return float(a["hp"]) / float(a["max_hp"]) < float(b["hp"]) / float(b["max_hp"])
		return float(a["progress"]) > float(b["progress"])
	)
	return enemies_in_range[0]

func _update_towers(dt: float, p: Dictionary) -> void:
	var global_speed: float = float(p["attack_speed_mult"]) * (1.5 if elapsed < barrier_until else 1.0)
	for i in range(9):
		var u: Variant = grid[i]["unit"]
		if u == null:
			continue
		u["cd"] = float(u["cd"]) - dt
		if float(u["cd"]) > 0.0:
			u["mp"] = minf(MAX_MP, float(u["mp"]) + float(p["mp_regen"]) * dt)
			continue
		var origin: Vector2 = GameData.grid_center(i)
		var target: Dictionary = _pick_target(u, origin)
		if target.is_empty():
			u["mp"] = minf(MAX_MP, float(u["mp"]) + float(p["mp_regen"]) * dt)
			continue
		var cfg: Dictionary = u["cfg"]
		var rarity: String = cfg.get("rarity", "")
		var kind: String = "magic" if rarity == "SR" or rarity == "SSR" else "physical"
		var atk: float = float(current_attack(u)) * float(p["attack_mult"]) * (1.0 + float(p["all_stat"]))
		atk *= 1.0 + float(u["bonus_atk"]) + float(u["spell_stacks"]) * 0.03
		var crit: bool = randf() < float(p["crit_chance"])
		if crit:
			atk *= 1.0 + float(p["crit_damage"])
		var execute: float = float(p["execute"]) + (float(p["boss_execute"]) if target["is_boss"] else 0.0)
		if execute > 0.0 and float(target["hp"]) / float(target["max_hp"]) <= execute and not target["is_boss"]:
			_damage(target, float(target["hp"]), "true", int(u["uid"]), "", {})
			_add_vfx("execute", target["pos"], Color("#ff4d6d"), 22.0)
		var event_id: String = "EV%d" % next_event
		next_event += 1
		_fire_projectile(u, origin, target, atk, kind, event_id, crit)
		_apply_skills(u, target, atk, "attack", event_id, crit)
		u["mp"] = minf(MAX_MP, float(u["mp"]) + 8.0 + float(p["mp_regen"]) * dt)
		u["cd"] = 1.0 / maxf(float(cfg.get("attackSpeed", 1.0)), 0.1) / maxf(global_speed, 0.01)

func _fire_projectile(u: Dictionary, origin: Vector2, target: Dictionary, damage: float, kind: String, event_id: String, crit: bool) -> void:
	var p: Dictionary = get_profile()
	var count: int = maxi(1, int(round(float(p["projectile_mult"]))))
	var rarity: String = u["cfg"].get("rarity", "")
	for _k in range(count):
		var dir: Vector2 = (target["pos"] - origin).normalized()
		if dir == Vector2.ZERO:
			dir = Vector2.RIGHT
		var col: Color = GameData.color_for_rarity(rarity)
		if kind == "magic":
			col = Color("#9b5de5")
		projectiles.append({
			"uid": next_uid, "pos": origin, "target": int(target["uid"]),
			"dir": dir, "speed": 330.0, "damage": damage / float(count),
			"kind": kind, "owner": int(u["uid"]), "color": col,
			"pierce": 0, "splash": 0.0, "event": event_id, "crit": crit,
		})
		next_uid += 1
	_add_vfx("shot", origin, GameData.color_for_rarity(rarity), 6.0)

func _update_projectiles(dt: float) -> void:
	var alive: Array[Dictionary] = []
	for pr in projectiles:
		var target: Dictionary = {}
		var tid: int = int(pr["target"])
		for e in enemies:
			if int(e["uid"]) == tid and float(e["hp"]) > 0.0:
				target = e
				break
		if target.is_empty():
			for e in enemies:
				if float(e["hp"]) > 0.0 and Vector2(pr["pos"]).distance_squared_to(e["pos"]) < 60.0 * 60.0:
					target = e
					break
		if target.is_empty():
			var np: Vector2 = Vector2(pr["pos"]) + Vector2(pr["dir"]) * float(pr["speed"]) * dt
			pr["pos"] = np
			if np.x < -20.0 or np.x > 500.0 or np.y < -20.0 or np.y > 380.0:
				continue
			alive.append(pr)
			continue
		var lead: Vector2 = (target["pos"] - Vector2(pr["pos"])).normalized()
		Vector2(pr["dir"]).lerp(lead, 0.35)
		pr["dir"] = lead
		var step: float = float(pr["speed"]) * dt
		if Vector2(pr["pos"]).distance_to(target["pos"]) > step + float(target["size"]) * 0.5:
			pr["pos"] = Vector2(pr["pos"]) + lead * step
			alive.append(pr)
			continue
		var dealt: float = _damage(target, float(pr["damage"]), String(pr["kind"]), int(pr["owner"]), String(pr["event"]), {})
		_add_vfx("burst", target["pos"], pr["color"], 7.0)
		if float(pr["splash"]) > 0.0:
			for e in enemies:
				if int(e["uid"]) != tid and float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) <= float(pr["splash"]):
					_damage(e, float(pr["damage"]) * 0.5, String(pr["kind"]), int(pr["owner"]), "", {})
		if int(pr["pierce"]) > 0:
			pr["pierce"] = int(pr["pierce"]) - 1
			var next_target: Dictionary = {}
			for e in enemies:
				if int(e["uid"]) != tid and float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) < 120.0:
					next_target = e
					break
			if not next_target.is_empty():
				pr["target"] = int(next_target["uid"])
				alive.append(pr)
	projectiles = alive

func _update_summons(dt: float) -> void:
	var alive: Array[Dictionary] = []
	for s in summons:
		s["ttl"] = float(s["ttl"]) - dt
		if float(s["ttl"]) <= 0.0:
			continue
		var owner: Dictionary = _find_unit(int(s["owner"]))
		if owner.is_empty():
			continue
		var origin: Vector2 = GameData.grid_center(int(owner["grid"]))
		var angle: float = elapsed * 2.0 + float(s["phase"])
		s["pos"] = origin + Vector2(cos(angle), sin(angle)) * 30.0
		s["cd"] = float(s["cd"]) - dt
		if float(s["cd"]) <= 0.0:
			var target: Dictionary = {}
			for e in enemies:
				if float(e["hp"]) > 0.0 and Vector2(s["pos"]).distance_to(e["pos"]) < 130.0:
					target = e
					break
			if not target.is_empty():
				_damage(target, float(s["damage"]), "magic", int(s["owner"]), "", {})
				_add_vfx("shot", s["pos"], Color("#c8b6ff"), 5.0)
			s["cd"] = float(s["interval"])
		alive.append(s)
	summons = alive

# ------------------------------------------------------------------
# 技能效果：消费 data/game_data.json 中的显式 params.effect
# ------------------------------------------------------------------
func _apply_skills(u: Dictionary, target: Dictionary, atk: float, trigger: String, event_id: String, crit: bool) -> void:
	if target.is_empty():
		return
	var cfg: Dictionary = u["cfg"]
	var uid: int = int(u["uid"])
	var level: int = int(u["level"])
	var stacks: int = int(u["stacks"])
	for skill in cfg.get("skills", []):
		if String(skill.get("trigger", "")) != trigger:
			continue
		if int(skill.get("unlockLevel", 1)) > level:
			continue
		var params: Dictionary = skill.get("params", {})
		if params.is_empty():
			continue
		if not event_id.is_empty() and trigger == "attack":
			var key: String = event_id + "_" + String(skill.get("id", ""))
			if triggered_events.has(key):
				continue
			triggered_events[key] = true
			if float(get_profile()["crit_reset"]) > 0.0 and crit and randf() < float(get_profile()["crit_reset"]):
				u["cd"] = 0.0
		_apply_effect(params, u, target, atk, trigger)

func _apply_effect(params: Dictionary, u: Dictionary, target: Dictionary, atk: float, trigger: String) -> void:
	var effect: String = String(params.get("effect", "passive"))
	var kind: String = String(params.get("kind", "physical"))
	var mult: float = float(params.get("multiplier", 1.0))
	var value: float = float(params.get("value", 0.0))
	var radius: float = float(params.get("radius", 0.0))
	var count: int = int(params.get("count", 1))
	var duration: float = float(params.get("duration", 2.0))
	var chance: float = float(params.get("chance", 1.0))
	var per_stack: float = float(params.get("perStack", 0.0))
	var uid: int = int(u["uid"])
	var stacks: int = int(u["stacks"])
	if effect != "passive" and chance < 1.0:
		if randf() > chance + per_stack * float(stacks - 1):
			return
	var amount: float = atk * mult + value
	match effect:
		"attack_enhance":
			var extra: Dictionary = {}
			for e in enemies:
				if int(e["uid"]) != int(target["uid"]) and float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) < 140.0:
					extra = e
					break
			var t: Dictionary = extra if not extra.is_empty() else target
			_damage(t, atk * mult, kind, uid, "", {})
			_add_vfx("burst", t["pos"], Color("#ffd166"), 9.0)
		"chain":
			var chained: Dictionary = target
			for _i in range(maxi(0, count)):
				var next_e: Dictionary = {}
				for e in enemies:
					if int(e["uid"]) != int(chained["uid"]) and float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(chained["pos"]) < 130.0:
						next_e = e
						break
				if next_e.is_empty():
					break
				_damage(next_e, atk * mult * pow(0.9, float(_i + 1)), kind, uid, "", {})
				_add_vfx("chain", next_e["pos"], Color("#8be9fd"), 12.0)
				chained = next_e
		"multi_shot":
			var others: Array[Dictionary] = []
			for e in enemies:
				if int(e["uid"]) != int(target["uid"]) and float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(Vector2(target["pos"])) < 160.0:
					others.append(e)
			for i in range(mini(count, others.size())):
				_damage(others[i], atk, kind, uid, "", {})
		"money_chance":
			var gold_gain: int = int(value + per_stack * float(stacks - 1))
			add_gold(maxi(1, gold_gain))
			stats["extra_gold"] = int(stats["extra_gold"]) + maxi(1, gold_gain)
			_add_vfx("coin", target["pos"], Color("#f5c842"), 8.0)
		"dot":
			var channel: String = String(params.get("channel", "poison"))
			var dps: float = float(params.get("dps", 10.0)) + per_stack * float(stacks - 1)
			_apply_dot(target, channel, uid, dps, duration)
			if float(params.get("slow", 0.0)) > 0.0:
				_apply_slow(target, 1.0 - float(params.get("slow", 0.0)) - float(params.get("slowPerStack", 0.0)) * float(stacks - 1), duration)
		"slow":
			_apply_slow(target, float(params.get("value", 0.85)), duration)
		"stun":
			for e in enemies:
				if float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) <= radius:
					_apply_stun(e, duration)
			_damage(target, atk * mult, kind, uid, "", {})
		"armor_shred":
			target["armor_shred"] = maxf(float(target["armor_shred"]), float(target["cfg"].get("baseArmor", 0)) * value)
		"pierce":
			for pr in projectiles:
				if int(pr["owner"]) == uid and int(pr["target"]) == int(target["uid"]):
					pr["pierce"] = maxi(int(pr["pierce"]), count)
		"splash":
			for pr in projectiles:
				if int(pr["owner"]) == uid and int(pr["target"]) == int(target["uid"]):
					pr["splash"] = maxf(float(pr["splash"]), radius if radius > 0.0 else 60.0)
		"summon":
			if summons.size() < 20:
				for _i in range(mini(count, 20 - summons.size())):
					summons.append({
						"uid": next_uid, "owner": uid, "pos": Vector2(target["pos"]),
						"damage": maxf(20.0, atk * mult * 0.5), "range": 150.0,
						"interval": 1.0, "cd": 0.4, "ttl": duration if duration > 1.0 else 12.0,
						"phase": randf() * TAU,
					})
					next_uid += 1
		"mana":
			u["mp"] = minf(MAX_MP, float(u["mp"]) + value)
		"gold":
			add_gold(int(value + per_stack * float(stacks - 1)))
			stats["extra_gold"] = int(stats["extra_gold"]) + int(value)
		"gold_damage":
			_damage(target, float(gold) * value + atk * mult, kind, uid, "", {})
		"percent_hp":
			_damage(target, float(target["max_hp"]) * value, kind, uid, "", {})
			_add_vfx("execute", target["pos"], Color("#ff6b9d"), 18.0)
		"knockback":
			target["progress"] = maxf(0.0, float(target["progress"]) - value / GameData.TRACK_LENGTH)
			_apply_slow(target, 1.0 - float(params.get("slow", 0.5)), duration)
		"area", "ultimate_area":
			var r: float = radius if radius < 900.0 else 480.0
			for e in enemies:
				if float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) <= r:
					_damage(e, atk * mult, kind, uid, "", {})
			_add_vfx("ultimate" if effect == "ultimate_area" else "burst", target["pos"], Color("#ff9f1c"), r * 0.5)
		"barrier":
			barrier_until = maxf(barrier_until, elapsed + duration)
			banner.emit("异变结界：全队攻速提升")
		"buff":
			for c in grid:
				var other: Variant = c["unit"]
				if other != null:
					other["bonus_atk"] = float(other["bonus_atk"]) + value
			stats["support_value"] = float(stats["support_value"]) + value
		_:
			pass

func _update_auto_skills(dt: float, p: Dictionary) -> void:
	for i in range(9):
		var u: Variant = grid[i]["unit"]
		if u == null:
			continue
		u["auto_cd"] = float(u["auto_cd"]) - dt
		var target: Dictionary = _pick_target(u, GameData.grid_center(i))
		if target.is_empty():
			continue
		for skill in u["cfg"].get("skills", []):
			var trigger: String = String(skill.get("trigger", ""))
			if trigger != "auto" and trigger != "ultimate":
				continue
			if int(skill.get("unlockLevel", 1)) > int(u["level"]):
				continue
			var params: Dictionary = skill.get("params", {})
			if params.is_empty():
				continue
			if trigger == "auto" and float(u["auto_cd"]) > 0.0:
				continue
			if trigger == "ultimate" and (float(u["mp"]) < MAX_MP or String(u.get("ult_mode", "auto")) != "auto"):
				continue
			_apply_effect(params, u, target, float(current_attack(u)), trigger)
			if trigger == "auto":
				u["auto_cd"] = maxf(2.0, 8.0 - float(u["stacks"]) * 0.2)
			else:
				u["mp"] = 0.0

func _update_seven(dt: float, p: Dictionary) -> void:
	var seven: Array = p.get("seven", [])
	if seven.is_empty():
		return
	seven_cd -= dt
	if seven_cd > 0.0:
		return
	seven_cd = 3.0
	for f in seven:
		var col: Color = GameData.color_for_faction(String(f))
		for e in enemies:
			if float(e["hp"]) > 0.0 and bool(p["lightning_field"]):
				_damage(e, 220.0, "magic", 0, "", {})
				_add_vfx("chain", e["pos"], col, 14.0)
		_add_vfx("field", Vector2(240, 180), col, 120.0)

func _check_wave_end(p: Dictionary) -> void:
	if not wave_active:
		return
	if not spawn_queue.is_empty() or not enemies.is_empty():
		return
	wave_active = false
	refresh_cost = 50
	triggered_events.clear()
	if wave % 10 == 0:
		for idx in [0, 2, 6, 8]:
			if not grid[idx]["unlocked"]:
				grid[idx]["unlocked"] = true
				banner.emit("Boss 震碎了阵眼封印！")
				break
	var interest: int = mini(200, int(float(gold) * 0.05))
	var skill_gold: int = int(minf(float(p["gold_per_wave"]), float(60 + 5 * wave)))
	var bonus: int = 150 + 32 * wave + interest + skill_gold
	add_gold(bonus)
	stats["extra_gold"] = int(stats["extra_gold"]) + skill_gold
	if wave >= GameData.TOTAL_WAVES:
		_finish(true)
	changed.emit()

func _add_vfx(kind: String, pos: Vector2, color: Color, radius: float, text: String = "") -> void:
	vfx.append({
		"kind": kind, "pos": pos, "color": color, "radius": radius,
		"text": text, "life": 0.55, "max": 0.55,
	})
	if vfx.size() > 220:
		vfx.pop_front()

func _update_vfx(dt: float) -> void:
	var alive: Array[Dictionary] = []
	for v in vfx:
		v["life"] = float(v["life"]) - dt
		if float(v["life"]) > 0.0:
			alive.append(v)
	vfx = alive

func _finish(win: bool) -> void:
	if ended:
		return
	ended = true
	wave_active = false
	stats["win"] = win
	var best_uid: int = 0
	var best_dmg: float = 0.0
	for c in grid:
		var u: Variant = c["unit"]
		if u != null and float(u.get("bonus_atk", 0.0)) > best_dmg:
			best_dmg = float(u["bonus_atk"])
			best_uid = int(u["uid"])
	if best_uid > 0:
		stats["mvp"] = _find_unit(best_uid)["cfg"].get("name", "")
	game_over.emit(win, wave, stats)
	changed.emit()
