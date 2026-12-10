extends Node
class_name GameEngine
## 纯逻辑引擎：移植自旧工程 src/engine/*.ts（无渲染、无 UI 依赖）
## 数值基线：docs/design/optimization-v3.8.md

signal changed
signal toast(message: String)
signal banner(message: String)
signal game_over(win: bool, wave: int, stats: Dictionary)
signal core_replace_requested(config: Dictionary)

const SEAL_COSTS: Array[int] = [1500, 3000, 5000, 8000]
const SEAL_INDICES: Array[int] = [0, 2, 6, 8]
## Boss 龙威：场上存在 Boss 时每 12 秒封印一座非核心阵眼 5 秒（塔与召唤物停攻）
const DRAGON_SEAL_INTERVAL: float = 12.0
const DRAGON_SEAL_DURATION: float = 5.0
const SHOP_LEVEL_COSTS: Array[int] = [0, 300, 600, 1000, 1500]
const SR_CHANCES: Array[float] = [0.12, 0.22, 0.35, 0.50, 0.65]
const KILL_THRESHOLDS: Array[int] = [6, 15, 28, 45, 66, 91, 120, 153, 190]
const N_STACK_MAX: int = 10
const MAX_MP: float = 100.0

## 特效生命周期（秒）：即时反馈短、持续领域长，避免 0.55s 一刀切读不出范围
const VFX_LIFE: Dictionary = {
	"hit": 0.14, "burst": 0.30, "death": 0.46, "shot": 0.16,
	"chain": 0.22, "ice": 0.90, "ultimate": 1.10, "coin": 0.70,
	"execute": 0.38, "field": 2.60, "timestop": 2.60, "levelup": 1.00,
	"damage": 0.72, "shield": 0.50, "heal": 0.60, "portal": 0.70,
	"quake": 0.7, "enrage": 1.0, "seal": 5.0,
}
## 绘制层级：0=地面（单位之前），1=单位层，2=空中，3=文本（最上）
const VFX_LAYER: Dictionary = {
	"field": 0, "timestop": 0, "portal": 0, "seal": 0,
	"shield": 1, "heal": 1,
	"damage": 3, "coin": 3, "levelup": 3,
}

## v4.7 环形跑道机制：怪物循环跑圈不消失，场上总数达阈值判负
## 难度档位：gap=波间隔(秒)，cap=场上判负阈值。实测通关率见 docs/dev/acceptance-checklist.md
const DIFFICULTIES: Dictionary = {
	"easy":   {"name": "轻松", "gap": 12.0, "cap": 40},
	"normal": {"name": "普通", "gap": 9.0,  "cap": 40},
	"hard":   {"name": "困难", "gap": 7.0,  "cap": 40},
	"expert": {"name": "极限", "gap": 5.0,  "cap": 40},
}
var difficulty: String = "normal"
var lose_monster_cap: int = 40      # 判负阈值（可配置）
var inter_wave_gap: float = 9.0     # 出怪队列清空后到下一波的固定间隔（秒）
var wave_clearing: bool = false     # 最后一波出完、正在清场（清空场上怪才通关）

## 设置难度并应用对应参数
func set_difficulty(key: String) -> void:
	if not DIFFICULTIES.has(key):
		return
	difficulty = key
	var cfg: Dictionary = DIFFICULTIES[key]
	inter_wave_gap = float(cfg.get("gap", 9.0))
	lose_monster_cap = int(cfg.get("cap", 40))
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
## 粒子池：环形复用固定槽位，零节点开销、移动端友好（v4.5）
var particles: Array[Dictionary] = []
var particle_cursor: int = 0
var seismic: float = 0.0 # Boss 降临/龙威的地面抖动剩余时间（低画质不抖）
const PARTICLE_MAX: int = 180
## 同目标 0.18 秒内的伤害合并，避免持续伤害刷屏；key=敌人 uid，value={time, amount, pos, kind}
var float_merge: Dictionary = {}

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
var time_stop_until: float = 0.0 # 永夜抄 7 羁绊：期间敌人停止移动
var seven_cd: float = 0.0
var dragon_seal_cd: float = DRAGON_SEAL_INTERVAL

## P0 契约字段（docs/mechanics/*）
var wave_extra_gold: int = 0          # 本波技能额外金币，受上限约束
var skill_cooldowns: Dictionary = {}  # 单位 uid -> {skill_id: 剩余CD}，替代共用 auto_cd
var buff_until: Dictionary = {}       # 单位 uid -> 到期时间
var buff_value: Dictionary = {}       # 单位 uid -> 当前增益（同名取最高）
var kb_timestamps: Dictionary = {}    # 敌人 uid -> 上次被击退时间（4 秒 CD）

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
			"index": i, "unlocked": not SEAL_INDICES.has(i),
			"unit": null,
		})
	var reimu: Dictionary = _make_unit(GameData.unit("ssr_reimu"), 4)
	grid[4]["unit"] = reimu
	bag_items.clear()
	enemies.clear()
	projectiles.clear()
	summons.clear()
	vfx.clear()
	float_merge.clear()
	wave_extra_gold = 0
	wave_clearing = false
	skill_cooldowns.clear()
	dragon_seal_cd = DRAGON_SEAL_INTERVAL
	buff_until.clear()
	buff_value.clear()
	kb_timestamps.clear()
	triggered_events.clear()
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
		"skill_cd": {}, # 按技能 id 独立冷却
		"attack_seq": 0, # 普攻计数，用于 cadence（每第 N 次触发）
		"atk_aura": 0.0, "speed_aura": 0.0, "spell_aura": 0.0, # passive 光环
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
	_apply_passives(u)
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
	profile_dirty = true # 移除 passive 光环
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

## 下一个封印的解封价格：按「已解封数量」递增，玩家可任选第一个解锁的角（都最便宜）
func next_seal_cost() -> int:
	var unlocked_count: int = 0
	for i in SEAL_INDICES:
		if bool(grid[i]["unlocked"]):
			unlocked_count += 1
	return SEAL_COSTS[mini(unlocked_count, SEAL_COSTS.size() - 1)]

func unlock_seal(cell_index: int) -> bool:
	var cell: Dictionary = grid[cell_index]
	if cell["unlocked"] or not SEAL_INDICES.has(cell_index):
		toast.emit("阵眼已开启")
		return false
	var cost: int = next_seal_cost()
	if gold < cost:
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
		if fm == 7:
			# 金钱即力量：每 500G +10%，总上限 +150%（防止金币无限放大）
			p["damage_mult"] += minf(float(gold) / 5000.0, 1.5)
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
	# passive 光环汇总（部署的被动单位提供，同名取最高）
	for c in grid:
		var pu: Variant = c["unit"]
		if pu == null:
			continue
		p["attack_mult"] += float(pu.get("atk_aura", 0.0))
		p["attack_speed_mult"] += float(pu.get("speed_aura", 0.0))
		p["damage_mult"] += float(pu.get("spell_aura", 0.0))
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
	_refresh_buffs()
	if float(p["time_stop_every"]) > 0.0:
		time_stop_cd -= d
		if time_stop_cd <= 0.0:
			time_stop_cd = float(p["time_stop_every"])
			time_stop_until = elapsed + float(p["time_stop_duration"])
			_add_vfx("timestop", Vector2(240, 180), Color("#8be9fd"), 220.0)
			banner.emit("蓬莱永夜 · 时间停滞")
	var stopped: bool = elapsed < time_stop_until
	_update_spawning(d, p)
	_update_enemies(d if not stopped else 0.0)
	_update_dragon_seal(d)
	_update_towers(d, p)
	_update_summons(d)
	_update_projectiles(d)
	_update_auto_skills(d, p)
	_update_seven(d, p)
	_update_vfx(d)
	_update_particles(d)
	seismic = maxf(0.0, seismic - d)
	# v4.7：场上怪物总数达阈值即判负（含清场阶段）
	if enemies.size() >= lose_monster_cap:
		_finish(false)
		return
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
		if enemies.size() >= lose_monster_cap:
			_finish(false)
			return
		var cfg: Dictionary = GameData.enemy_cfg(String(s["id"]))
		if cfg.is_empty():
			continue
		var enemy: Dictionary = _make_enemy(cfg, p)
		enemies.append(enemy)
		# Boss 降临演出：地面裂纹 + 碎屑（v4.5）
		if bool(enemy["is_boss"]):
			_add_vfx("quake", enemy["pos"], Color("#ff6b4a"), float(enemy["size"]) * 2.4)
			emit_particles(enemy["pos"], Color("#ff8a5c"), 14, 140.0, 0.8)
			seismic = 0.45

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
		"last_hit": 0, "is_boss": is_boss, "elite": armor >= 20.0, "enraged": false,
		"size": float(cfg.get("size", 12)), "color": GameData.color_from_hex(String(cfg.get("color", "#ffffff"))),
	}

func _control_limits(e: Dictionary) -> Array[float]:
	if bool(e.get("is_boss", false)):
		return [0.85, 0.45, 3.0]
	elif bool(e.get("elite", false)):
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
		# v4.7：怪物不会离场，走完一圈回到起点继续循环，直到被击杀或场上总数达阈值判负
		if float(e["progress"]) >= 1.0:
			e["progress"] = fmod(float(e["progress"]), 1.0)
			_add_vfx("portal", e["pos"], Color("#c8b6ff"), float(e["size"]) * 1.2)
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
	# Boss 狂怒：血量首次跌破 50% 触发一次红色脉冲 + 碎屑（v4.5）
	if bool(e.get("is_boss", false)) and not bool(e.get("enraged", false)) \
			and float(e["hp"]) > 0.0 and float(e["hp"]) <= float(e["max_hp"]) * 0.5:
		e["enraged"] = true
		_add_vfx("enrage", e["pos"], Color("#ff4d6d"), float(e["size"]) * 2.0)
		emit_particles(e["pos"], Color("#ff4d6d"), 12, 120.0, 0.6)
		seismic = maxf(seismic, 0.2)
	if source_uid > 0:
		e["last_hit"] = source_uid
	stats["effective_damage"] = float(stats["effective_damage"]) + actual
	if actual > 0.0 and event_id != "":
		_add_vfx("hit", e["pos"], Color("#fff0b3"), 3.0)
	if actual > 0.0:
		_push_float_text(e, actual, kind)
	# onHit：仅普攻命中触发（event_id 非空），DOT/召唤/附伤不触发；防递归
	if actual > 0.0 and not event_id.is_empty() and source_uid > 0 and not bool(opts.get("no_onhit", false)):
		_trigger_on_hit(source_uid, e, actual)
	return actual

## onHit：命中后触发（与 attack 分离，只在真实命中后结算）
func _trigger_on_hit(source_uid: int, target: Dictionary, damage: float) -> void:
	var key: String = "hit_%d" % source_uid
	if triggered_events.has(key):
		return
	var u: Dictionary = _find_unit(source_uid)
	if u.is_empty():
		return
	triggered_events[key] = true
	for skill in u["cfg"].get("skills", []):
		if String(skill.get("trigger", "")) != "onHit":
			continue
		if int(skill.get("unlockLevel", 1)) > int(u["level"]):
			continue
		var p: Dictionary = skill.get("params", {}).duplicate()
		p["no_onhit"] = true # 防止 onHit 派生伤害再次触发
		_apply_effect(p, u, target, damage, "onHit")

func _kill_enemy(e: Dictionary) -> void:
	if bool(e.get("rewarded", false)):
		return
	e["rewarded"] = true
	var cfg: Dictionary = e["cfg"]
	add_gold(int(cfg.get("goldReward", 10)))
	stats["kills"] = int(stats["kills"]) + 1
	team_kill_xp += 1
	_add_vfx("death", e["pos"], e["color"], float(e["size"]) * 1.6)
	emit_particles(e["pos"], Color(e["color"]), 10, 110.0, 0.55)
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
	if float(e.get("immune", 0.0)) > 0.0:
		return
	# 契约：Boss 可吃 0.45s 硬控 + 3s 免疫（status-systems.md 建议口径）
	var capped: float = minf(seconds, limits[1])
	if capped <= 0.0:
		return
	e["stun"] = maxf(float(e.get("stun", 0.0)), capped)
	_add_vfx("ice", e["pos"], Color("#8be9fd"), float(e.get("size", 12.0)))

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

## 按 selector 选目标（docs/design/td-skill-system.md §3）
func _select_by(selector: String, origin: Vector2, radius: float, count: int) -> Array[Dictionary]:
	var pool: Array[Dictionary] = []
	var r2: float = radius * radius
	for e in enemies:
		if float(e.get("hp", 0.0)) <= 0.0:
			continue
		if origin.distance_squared_to(Vector2(e["pos"])) <= r2:
			pool.append(e)
	if pool.is_empty():
		return []
	match selector:
		"strongest":
			pool.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["max_hp"]) > float(b["max_hp"]))
		"lowestHp":
			pool.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["hp"]) / maxf(1.0, float(a["max_hp"])) < float(b["hp"]) / maxf(1.0, float(b["max_hp"])))
		"densest":
			# 以每个候选为中心统计附近敌人数，取最密集处
			var best: Dictionary = pool[0]
			var best_n: int = -1
			for e in pool:
				var n: int = 0
				for o in pool:
					if Vector2(o["pos"]).distance_squared_to(Vector2(e["pos"])) <= 3600.0:
						n += 1
				if n > best_n:
					best_n = n
					best = e
			return [best]
		"slowed":
			var slowed: Array[Dictionary] = []
			for e in pool:
				if float(e.get("slow", 1.0)) < 0.99:
					slowed.append(e)
			if not slowed.is_empty():
				pool = slowed
		"nearest":
			pool.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return origin.distance_squared_to(Vector2(a["pos"])) < origin.distance_squared_to(Vector2(b["pos"])))
		_: # front / target：按路径进度
			pool.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["progress"]) > float(b["progress"]))
	if count <= 0 or count >= pool.size():
		return pool
	return pool.slice(0, count)

## 按 shape 过滤命中目标（docs/design/td-skill-system.md §4）
func _shape_hits(shape: String, origin: Vector2, target_pos: Vector2, radius: float, angle_deg: float, width: float, max_count: int) -> Array[Dictionary]:
	var pool: Array[Dictionary] = []
	match shape:
		"fan":
			var axis: Vector2 = (target_pos - origin).normalized()
			if axis == Vector2.ZERO:
				axis = Vector2.RIGHT
			var cos_half: float = cos(deg_to_rad(angle_deg * 0.5))
			for e in enemies:
				if float(e.get("hp", 0.0)) <= 0.0:
					continue
				var to_e: Vector2 = Vector2(e["pos"]) - origin
				if to_e.length() > radius:
					continue
				if to_e.length() > 0.01 and axis.dot(to_e.normalized()) >= cos_half:
					pool.append(e)
		"line":
			var axis2: Vector2 = (target_pos - origin).normalized()
			if axis2 == Vector2.ZERO:
				axis2 = Vector2.RIGHT
			var normal: Vector2 = Vector2(-axis2.y, axis2.x)
			for e in enemies:
				if float(e.get("hp", 0.0)) <= 0.0:
					continue
				var rel: Vector2 = Vector2(e["pos"]) - origin
				var along: float = axis2.dot(rel)
				if along < 0.0 or along > radius:
					continue
				if absf(normal.dot(rel)) <= maxf(6.0, width):
					pool.append(e)
		"ring":
			for e in enemies:
				if float(e.get("hp", 0.0)) <= 0.0:
					continue
				var d: float = Vector2(e["pos"]).distance_to(target_pos)
				if d <= radius and d >= maxf(0.0, radius - maxf(8.0, width)):
					pool.append(e)
		"circle":
			return _select_by("front", target_pos, radius, max_count)
		_: # single / chain
			for e in enemies:
				if float(e.get("hp", 0.0)) > 0.0 and Vector2(e["pos"]).distance_to(target_pos) <= maxf(20.0, radius):
					pool.append(e)
	if pool.is_empty():
		return []
	pool.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["progress"]) > float(b["progress"]))
	if max_count > 0 and max_count < pool.size():
		return pool.slice(0, max_count)
	return pool

func _update_towers(dt: float, p: Dictionary) -> void:
	var global_speed: float = float(p["attack_speed_mult"]) * (1.5 if elapsed < barrier_until else 1.0)
	for i in range(9):
		var u: Variant = grid[i]["unit"]
		if u == null:
			continue
		if is_cell_sealed(i):
			continue # 龙威封印：该塔停止攻击（冷却也暂停）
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
		if elapsed < time_stop_until and float(p["time_stop_every"]) > 0.0:
			kind = "true" # 永夜抄 7 羁绊：时停期间伤害转真伤
		var atk: float = float(current_attack(u)) * float(p["attack_mult"]) * (1.0 + float(p["all_stat"]))
		atk *= 1.0 + float(u["bonus_atk"]) + float(u["spell_stacks"]) * 0.03
		var crit: bool = randf() < float(p["crit_chance"])
		if crit:
			atk *= 1.0 + float(p["crit_damage"])
		# 斩杀：普通怪用 execute，Boss 只用 7 羁绊专属 boss_execute
		var execute: float = float(p["boss_execute"]) if bool(target["is_boss"]) else float(p["execute"])
		if execute > 0.0 and float(target["hp"]) / float(target["max_hp"]) <= execute:
			_damage(target, float(target["hp"]), "true", int(u["uid"]), "", {})
			_add_vfx("execute", target["pos"], Color("#ff4d6d"), 22.0)
		# 绀珠传 7 羁绊：每次命中附加 5% 最大生命粉碎伤害（≤3A）
		if float(p["max_hp_damage"]) > 0.0:
			var crush: float = minf(float(target["max_hp"]) * float(p["max_hp_damage"]), atk * 3.0)
			_damage(target, crush, "true", int(u["uid"]), "", {})
			_add_vfx("execute", target["pos"], Color("#f5c842"), 16.0)
		var event_id: String = "EV%d" % next_event
		next_event += 1
		u["attack_seq"] = int(u.get("attack_seq", 0)) + 1 # cadence 判定基数
		_fire_projectile(u, origin, target, atk, kind, event_id, crit)
		_apply_skills(u, target, atk, "attack", event_id, crit)
		u["mp"] = minf(MAX_MP, float(u["mp"]) + 8.0 + float(p["mp_regen"]) * dt)
		u["cd"] = 1.0 / maxf(float(cfg.get("attackSpeed", 1.0)), 0.1) / maxf(global_speed, 0.01)

func _fire_projectile(u: Dictionary, origin: Vector2, target: Dictionary, damage: float, kind: String, event_id: String, crit: bool) -> void:
	var p: Dictionary = get_profile()
	var count: int = maxi(1, int(round(float(p["projectile_mult"]))))
	var rarity: String = u["cfg"].get("rarity", "")
	# 地灵殿 7 羁绊：弹道 ×3，每发 60% 伤害（总计 1.8×，不再是"视觉变多、总伤不变"）
	var per_damage: float = damage if count == 1 else damage * 0.6
	for _k in range(count):
		var dir: Vector2 = (target["pos"] - origin).normalized()
		if dir == Vector2.ZERO:
			dir = Vector2.RIGHT
		if count > 1:
			dir = dir.rotated((float(_k) - float(count - 1) * 0.5) * 0.09)
		var col: Color = GameData.color_for_rarity(rarity)
		if kind == "magic":
			col = Color("#9b5de5")
		projectiles.append({
			"uid": next_uid, "pos": origin, "target": int(target["uid"]),
			"dir": dir, "speed": 330.0, "damage": per_damage,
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
		emit_particles(target["pos"], Color(pr["color"]), 4, 70.0, 0.35)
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
		if is_cell_sealed(int(owner["grid"])):
			alive.append(s) # 龙威封印：召唤物仍环绕但停止开火
			continue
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
## 部署/升级时应用 passive 技能（静态光环）
func _apply_passives(u: Dictionary) -> void:
	for skill in u["cfg"].get("skills", []):
		if String(skill.get("trigger", "")) != "passive":
			continue
		if int(skill.get("unlockLevel", 1)) > int(u["level"]):
			continue
		var params: Dictionary = skill.get("params", {})
		if params.is_empty():
			continue
		_apply_effect(params, u, u, float(current_attack(u)), "passive")

## 手动释放大招（ult_mode=manual/hold 时由 UI 调用）
func cast_ultimate(cell_index: int) -> bool:
	if cell_index < 0 or cell_index >= grid.size():
		return false
	var u: Variant = grid[cell_index]["unit"]
	if u == null:
		return false
	if float(u["mp"]) < MAX_MP:
		toast.emit("MP 不足，大招需要 100")
		return false
	var target: Dictionary = _pick_target(u, GameData.grid_center(cell_index))
	if target.is_empty():
		toast.emit("射程内无目标")
		return false
	_apply_ultimate(u, target)
	return true

## 释放大招的内部实现（auto 与 manual 共用）
func _apply_ultimate(u: Dictionary, target: Dictionary) -> void:
	if float(u["mp"]) < MAX_MP:
		return
	var atk: float = float(current_attack(u))
	_apply_skills(u, target, atk, "ultimate", "", false)
	u["mp"] = 0.0
	# onCast：本次施法后触发全队协同
	_trigger_on_cast(u, target, atk)

## onCast：友军施法后触发的协同（带内置 CD，防止无限循环）
func _trigger_on_cast(caster: Dictionary, target: Dictionary, atk: float) -> void:
	var key: String = "cast_%d" % int(caster["uid"])
	if triggered_events.has(key):
		return
	triggered_events[key] = true
	for i in range(9):
		var ally: Variant = grid[i]["unit"]
		if ally == null:
			continue
		for skill in ally["cfg"].get("skills", []):
			if String(skill.get("trigger", "")) != "onCast":
				continue
			if int(skill.get("unlockLevel", 1)) > int(ally["level"]):
				continue
			_apply_effect(skill.get("params", {}), ally, target, atk, "onCast")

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
		# cadence：每第 N 次普攻触发（attack_seq 从 1 开始）
		if trigger == "attack":
			var cadence: int = maxi(1, int(params.get("cadence", 1)))
			if int(u.get("attack_seq", 1)) % cadence != 0:
				continue
		if not event_id.is_empty() and trigger == "attack":
			var key: String = event_id + "_" + String(skill.get("id", ""))
			if triggered_events.has(key):
				continue
			triggered_events[key] = true
			if float(get_profile()["crit_reset"]) > 0.0 and crit and randf() < float(get_profile()["crit_reset"]):
				u["cd"] = 0.0
		_apply_effect(params, u, target, atk, trigger)

## 条件增伤：对精英/Boss、低血目标额外加成（docs/td-skill-system.md §2）
func _conditional_damage(base: float, e: Dictionary, params: Dictionary) -> float:
	var dmg: float = base
	var vs_boss: float = float(params.get("bonusVsBoss", 0.0))
	if vs_boss > 0.0 and (bool(e.get("is_boss", false)) or bool(e.get("elite", false))):
		dmg *= 1.0 + vs_boss
	var low_hp: float = float(params.get("bonusLowHp", 0.0))
	if low_hp > 0.0 and float(e["hp"]) / maxf(1.0, float(e["max_hp"])) <= 0.35:
		dmg *= 1.0 + low_hp
	return dmg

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
			# 兼容旧数据：等同 empower（本次攻击强化），但优先读显式字段
			_damage(target, atk * mult, kind, uid, "", {})
			_add_vfx("hit", target["pos"], Color("#ffd166"), 6.0)
		"extra_shot":
			# 追加弹：对当前目标补一发，伤害 A×mult
			_damage(target, atk * mult, kind, uid, "", {})
			_add_vfx("shot", target["pos"], Color("#ffd166"), 7.0)
		"empower":
			# 本次强化：对目标追加 A×mult 真伤/对应伤害
			_damage(target, atk * mult, kind, uid, "", {})
			_add_vfx("burst", target["pos"], Color("#ffd166"), 8.0)
		"splash_hit":
			# 范围溅射：以目标为圆心 radius 内全体 A×mult（最多 count 个）
			var hits: int = 0
			var r: float = radius if radius > 0.0 else 70.0
			for e in enemies:
				if hits >= count:
					break
				if float(e["hp"]) > 0.0 and Vector2(e["pos"]).distance_to(target["pos"]) <= r:
					_damage(e, atk * mult, kind, uid, "", {})
					hits += 1
			_add_vfx("burst", target["pos"], Color("#ffd166"), r * 0.6)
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
			_grant_extra_gold(maxi(1, gold_gain), target["pos"])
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
		"cd_reduce":
			# 击杀刷新：减少当前普攻冷却，最低 0
			u["cd"] = maxf(0.0, float(u["cd"]) - clampf(value, 0.0, 2.0))
			for sid in u.get("skill_cd", {}).keys():
				u["skill_cd"][sid] = maxf(0.0, float(u["skill_cd"][sid]) - clampf(value, 0.0, 2.0))
		"gold":
			_grant_extra_gold(maxi(1, int(value + per_stack * float(stacks - 1))), target["pos"])
		"gold_damage":
			# 金币增伤上限 6A，防止后期金币无限放大
			var bonus: float = minf(float(gold) * value, atk * 6.0)
			_damage(target, bonus + atk * mult, kind, uid, "", {})
		"percent_hp":
			# 单次 ≤3A，Boss 减半（docs/mechanics/damage-contract.md）
			var pct: float = float(target["max_hp"]) * value
			if bool(target.get("is_boss", false)):
				pct *= 0.5
			pct = minf(pct, atk * 3.0)
			_damage(target, pct, kind, uid, "", {})
			_add_vfx("execute", target["pos"], Color("#ff6b9d"), 18.0)
		"knockback":
			_apply_knockback(target, value, duration)
		"area", "ultimate_area":
			var r: float = radius if radius < 900.0 else 480.0
			var shape: String = String(params.get("shape", "circle"))
			var max_t: int = int(params.get("maxTargets", 0))
			if max_t <= 0:
				max_t = count
			var sel: String = String(params.get("selector", "front"))
			var hits: Array[Dictionary] = []
			if shape == "circle" or shape == "ring":
				hits = _shape_hits(shape, Vector2(target["pos"]), Vector2(target["pos"]), r, 90.0, float(params.get("width", 8.0)), max_t)
			else:
				# fan/line 从施法者指向目标；origin 用单位所在格
				var origin: Vector2 = GameData.grid_center(int(u.get("grid", 4)))
				hits = _shape_hits(shape, origin, Vector2(target["pos"]), r, float(params.get("angle", 90.0)), float(params.get("width", 12.0)), max_t)
			if hits.is_empty() and shape != "circle":
				hits = _select_by(sel, Vector2(target["pos"]), r, max_t)
			for e in hits:
				var dmg: float = _conditional_damage(atk * mult, e, params)
				_damage(e, dmg, kind, uid, "", {})
			var vfx_kind: String = "ultimate" if effect == "ultimate_area" else "burst"
			var vfx_angle: float = 0.0
			if shape == "fan" or shape == "line":
				var origin_v: Vector2 = GameData.grid_center(int(u.get("grid", 4)))
				vfx_angle = (Vector2(target["pos"]) - origin_v).angle()
				vfx_kind = "fan" if shape == "fan" else "laser"
			elif shape == "ring":
				vfx_kind = "ring"
			_add_vfx(vfx_kind, target["pos"], Color("#ff9f1c"), r * 0.5)
			if vfx_kind == "fan" or vfx_kind == "laser":
				vfx[-1]["seed"] = vfx_angle
		"barrier":
			barrier_until = maxf(barrier_until, elapsed + duration)
			banner.emit("异变结界：全队攻速提升")
		"buff":
			# 限时增益，同名取最高，上限 50%
			_apply_buff(u, value, duration)
			for c in grid:
				var other: Variant = c["unit"]
				if other != null:
					_apply_buff(other, value, duration)
		"atk_aura":
			u["atk_aura"] = clampf(value, 0.0, 0.5)
			profile_dirty = true
		"speed_aura":
			u["speed_aura"] = clampf(value, 0.0, 0.5)
			profile_dirty = true
		"spell_aura":
			u["spell_aura"] = clampf(value, 0.0, 0.5)
			profile_dirty = true
		"global_slow":
			# 全图常驻减速：给所有敌人叠加一个永久 slow（上限由 _control_limits 约束）
			for e in enemies:
				_apply_slow(e, 1.0 - clampf(value, 0.0, 0.4), 999.0)
		"passive":
			# 静态修正已在各 effect 分支处理；未识别的 passive 不生效
			pass
		_:
			pass

func _update_auto_skills(dt: float, p: Dictionary) -> void:
	for i in range(9):
		var u: Variant = grid[i]["unit"]
		if u == null:
			continue
		var cds: Dictionary = u.get("skill_cd", {})
		# 递增所有技能冷却
		for sid in cds.keys():
			cds[sid] = maxf(0.0, float(cds[sid]) - dt)
		u["skill_cd"] = cds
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
			var sid: String = String(skill.get("id", trigger))
			if trigger == "auto" and float(cds.get(sid, 0.0)) > 0.0:
				continue
			if trigger == "ultimate" and (float(u["mp"]) < MAX_MP or String(u.get("ult_mode", "auto")) != "auto"):
				continue
			var atk_now: float = float(current_attack(u))
			_apply_effect(params, u, target, atk_now, trigger)
			if trigger == "auto":
				# 每技能独立 CD，取 params.cooldown，最低 2 秒（契约）
				var base_cd: float = float(params.get("cooldown", 8.0))
				cds[sid] = maxf(2.0, base_cd - float(u["stacks"]) * 0.2)
			else:
				u["mp"] = 0.0
				_trigger_on_cast(u, target, atk_now)
		u["skill_cd"] = cds

## Boss 龙威封印：场上存在 Boss 时每 12 秒封印一座非核心已部署阵眼 5 秒
func _update_dragon_seal(dt: float) -> void:
	var boss_alive: bool = false
	for e in enemies:
		if float(e.get("hp", 0.0)) > 0.0 and bool(e.get("is_boss", false)):
			boss_alive = true
			break
	if not boss_alive:
		# 没有 Boss 时重置冷却，下一只 Boss 仍给满 12 秒准备时间
		dragon_seal_cd = DRAGON_SEAL_INTERVAL
		return
	dragon_seal_cd -= dt
	if dragon_seal_cd > 0.0:
		return
	dragon_seal_cd = DRAGON_SEAL_INTERVAL
	var candidates: Array[int] = []
	for i in range(9):
		if i == 4 or not bool(grid[i]["unlocked"]) or grid[i]["unit"] == null:
			continue
		if is_cell_sealed(i):
			continue
		candidates.append(i)
	if candidates.is_empty():
		return
	apply_dragon_seal(candidates[randi() % candidates.size()])

## 封印单座阵眼（公开以便验证钩子直接驱动）
func apply_dragon_seal(cell_index: int) -> bool:
	if cell_index < 0 or cell_index >= grid.size() or cell_index == 4:
		return false
	var cell: Dictionary = grid[cell_index]
	if not bool(cell["unlocked"]) or cell["unit"] == null:
		return false
	cell["sealed_until"] = elapsed + DRAGON_SEAL_DURATION
	var c: Vector2 = GameData.grid_center(cell_index)
	_add_vfx("seal", c, Color("#9b6bd6"), 34.0)
	seismic = maxf(seismic, 0.15)
	banner.emit("龙威封印 · %d 号阵眼停攻" % (cell_index + 1))
	changed.emit()
	return true

func is_cell_sealed(cell_index: int) -> bool:
	if cell_index < 0 or cell_index >= grid.size():
		return false
	return float(grid[cell_index].get("sealed_until", 0.0)) > elapsed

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
	# v4.7：出怪队列清空即结算本波，不等场上怪物清空（怪物会循环跑到被杀）
	if not spawn_queue.is_empty():
		return
	# 最后一波：进入清场模式，必须杀光场上所有怪才通关
	if wave >= GameData.TOTAL_WAVES:
		if enemies.is_empty():
			wave_active = false
			_finish(true)
		else:
			wave_clearing = true
		changed.emit()
		return
	# 固定间隔：队列空后开始倒计时，到点自动开下一波（连续出怪）
	countdown = inter_wave_gap
	wave_active = false
	refresh_cost = 50
	wave_extra_gold = 0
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
	changed.emit()

## 技能额外金币：全队每波上限 60 + 5×波次（docs/mechanics/economy-bag.md）
func _grant_extra_gold(amount: int, pos: Vector2) -> void:
	if amount <= 0:
		return
	var cap: int = 60 + 5 * wave
	var room: int = maxi(0, cap - wave_extra_gold)
	var gain: int = mini(amount, room)
	if gain <= 0:
		return
	wave_extra_gold += gain
	add_gold(gain)
	stats["extra_gold"] = int(stats["extra_gold"]) + gain
	_add_vfx("coin", pos, Color("#f5c842"), 8.0, "+%dG" % gain)

## 增益：限时、同名取最高、上限 50%（docs/mechanics/damage-contract.md）
func _apply_buff(u: Dictionary, amount: float, duration: float) -> void:
	var uid: int = int(u["uid"])
	var v: float = clampf(amount, 0.0, 0.5)
	if v <= float(buff_value.get(uid, 0.0)) and elapsed < float(buff_until.get(uid, 0.0)):
		return # 同名/更弱增益不覆盖更强的
	buff_value[uid] = v
	buff_until[uid] = elapsed + duration
	stats["support_value"] = float(stats["support_value"]) + v

func _refresh_buffs() -> void:
	for uid in buff_value.keys():
		if elapsed >= float(buff_until.get(uid, 0.0)):
			buff_value.erase(uid)
			buff_until.erase(uid)
	# 同步到单位的 bonus_atk（由 current_attack 读取）
	for c in grid:
		var u: Variant = c["unit"]
		if u != null:
			u["bonus_atk"] = float(buff_value.get(int(u["uid"]), 0.0))

## 击退：普通怪退进度，Boss 改短顿；每目标 4 秒 CD（docs/mechanics/status-systems.md）
func _apply_knockback(target: Dictionary, value: float, slow_dur: float) -> void:
	var uid: int = int(target.get("uid", 0))
	if elapsed - float(kb_timestamps.get(uid, -99.0)) < 4.0:
		return
	kb_timestamps[uid] = elapsed
	if bool(target.get("is_boss", false)):
		# Boss 不位移，改为 0.2 秒短顿（用 stun，但 Boss 硬控上限 0.45s）
		_apply_stun(target, 0.2)
	else:
		target["progress"] = maxf(0.0, float(target["progress"]) - value / GameData.TRACK_LENGTH)
		_apply_slow(target, 0.5, slow_dur)
	_add_vfx("hit", target["pos"], Color("#ffd166"), 6.0)

## 发射粒子到环形池：超过上限覆盖最旧槽位，避免无限增长
func emit_particles(pos: Vector2, color: Color, amount: int, speed: float = 90.0, life: float = 0.55) -> void:
	# 低画质减半（Settings 通过 low_quality 传入由调用方控制 amount，这里只做硬上限）
	var n: int = clampi(amount, 2, 16)
	for _i in range(n):
		var ang: float = randf() * TAU
		var spd: float = speed * (0.45 + randf() * 0.75)
		var p: Dictionary = {
			"pos": pos + Vector2(cos(ang), sin(ang)) * 3.0,
			"vel": Vector2(cos(ang), sin(ang)) * spd,
			"life": life * (0.7 + randf() * 0.5),
			"max": life, "color": color,
			"size": 1.6 + randf() * 2.2,
		}
		if particles.size() < PARTICLE_MAX:
			particles.append(p)
		else:
			particles[particle_cursor] = p
			particle_cursor = (particle_cursor + 1) % PARTICLE_MAX

func _update_particles(dt: float) -> void:
	var alive: Array[Dictionary] = []
	for p in particles:
		p["life"] = float(p["life"]) - dt
		if float(p["life"]) <= 0.0:
			continue
		p["pos"] = Vector2(p["pos"]) + Vector2(p["vel"]) * dt
		p["vel"] = Vector2(p["vel"]) * (1.0 - 2.2 * dt) # 阻尼
		alive.append(p)
	particles = alive
	particle_cursor = 0

func _add_vfx(kind: String, pos: Vector2, color: Color, radius: float, text: String = "") -> void:
	var life: float = float(VFX_LIFE.get(kind, 0.55))
	vfx.append({
		"kind": kind, "pos": pos, "color": color, "radius": radius,
		"text": text, "life": life, "max": life,
		"layer": int(VFX_LAYER.get(kind, 2)),
		"seed": randf() * 1000.0, # 固定闪电折线用，创建时定一次，之后不再随机
	})
	if vfx.size() > 220:
		vfx.pop_front()

## 伤害数字：同目标 0.18 秒内合并累加，避免多弹/持续伤害刷屏
func _push_float_text(e: Dictionary, amount: float, kind: String) -> void:
	var uid: int = int(e.get("uid", 0))
	var now: float = elapsed
	var key: int = uid
	if float_merge.has(key):
		var rec: Dictionary = float_merge[key]
		if now - float(rec["time"]) < 0.18:
			rec["amount"] = float(rec["amount"]) + amount
			rec["time"] = now
			rec["pos"] = e["pos"]
			rec["kind"] = kind
			return
	var col: Color = Color("#fff6d5") # 物理
	if kind == "magic":
		col = Color("#bfe4ff")
	elif kind == "true":
		col = Color("#ffd166")
	float_merge[key] = {"time": now, "amount": amount, "pos": e["pos"], "kind": kind, "color": col}

func _flush_float_text() -> void:
	var stale: Array = []
	for key in float_merge.keys():
		var rec: Dictionary = float_merge[key]
		if elapsed - float(rec["time"]) >= 0.12:
			var amt: float = float(rec["amount"])
			if amt >= 1.0:
				_add_vfx("damage", rec["pos"], rec["color"], 0.0, str(roundi(amt)))
			stale.append(key)
	for key in stale:
		float_merge.erase(key)

func _update_vfx(dt: float) -> void:
	_flush_float_text()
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

# ------------------------------------------------------------------
# 本局存档（user://run.save）：保存阵容/金币/波次/商店，退出重进可续玩
# ------------------------------------------------------------------
const SAVE_PATH: String = "user://run.save"

## 把单位字典压缩为可序列化字段（cfg 由 id 重建，避免存整份配置）
func _pack_unit(u: Dictionary) -> Dictionary:
	return {
		"id": String(u.get("id", "")),
		"level": int(u.get("level", 1)),
		"stacks": int(u.get("stacks", 0)),
		"kills": int(u.get("kills", 0)),
		"mp": float(u.get("mp", 0.0)),
		"grid": int(u.get("grid", -1)),
		"ult_mode": String(u.get("ult_mode", "auto")),
		"priority": String(u.get("priority", "front")),
	}

func _unpack_unit(d: Dictionary, cell: int) -> Dictionary:
	var cfg: Dictionary = GameData.unit(String(d.get("id", "")))
	if cfg.is_empty():
		return {}
	var u: Dictionary = _make_unit(cfg, cell)
	u["level"] = clampi(int(d.get("level", 1)), 1, 3)
	u["stacks"] = clampi(int(d.get("stacks", 0)), 0, N_STACK_MAX)
	u["kills"] = maxi(0, int(d.get("kills", 0)))
	u["mp"] = clampf(float(d.get("mp", 0.0)), 0.0, MAX_MP)
	u["ult_mode"] = String(d.get("ult_mode", "auto"))
	u["priority"] = String(d.get("priority", "front"))
	u["next_at"] = _next_threshold(String(cfg.get("rarity", "")), u["level"])
	return u

func save_run() -> bool:
	if ended:
		return false
	var data: Dictionary = {
		"version": 1,
		"difficulty": difficulty,
		"gold": gold, "wave": wave, "shop_level": shop_level,
		"shop_slots": [], "active_factions": active_factions,
		"refresh_cost": refresh_cost, "upgrade_locked": upgrade_locked,
		"pity_target": pity_target, "pity_fail": pity_fail,
		"seen_ids": seen_ids, "maxed_n_ids": maxed_n_ids,
		"team_kill_xp": team_kill_xp, "bag_unlocked": bag_unlocked,
		"grid": [], "bag": [],
	}
	for cell in grid:
		var u: Variant = cell["unit"]
		data["grid"].append({
			"unlocked": bool(cell["unlocked"]),
			"unit": _pack_unit(u) if u != null else {},
		})
	for u in bag_items:
		data["bag"].append(_pack_unit(u))
	for slot in shop_slots:
		data["shop_slots"].append(String(slot.get("id", "")) if slot != null else "")
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(data))
	f.close()
	return true

func has_save() -> bool:
	return FileAccess.file_exists(SAVE_PATH)

func load_run() -> bool:
	if not FileAccess.file_exists(SAVE_PATH):
		return false
	var f := FileAccess.open(SAVE_PATH, FileAccess.READ)
	if f == null:
		return false
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	f.close()
	if typeof(parsed) != TYPE_DICTIONARY:
		return false
	var data: Dictionary = parsed
	if int(data.get("version", 0)) != 1:
		return false
	set_difficulty(String(data.get("difficulty", "normal")))
	# 先重置到干净状态
	start()
	gold = maxi(0, int(data.get("gold", 300)))
	wave = maxi(0, int(data.get("wave", 0)))
	shop_level = clampi(int(data.get("shop_level", 1)), 1, 5)
	refresh_cost = maxi(0, int(data.get("refresh_cost", 50)))
	upgrade_locked = bool(data.get("upgrade_locked", false))
	pity_target = String(data.get("pity_target", ""))
	pity_fail = maxi(0, int(data.get("pity_fail", 0)))
	seen_ids = data.get("seen_ids", {})
	maxed_n_ids = data.get("maxed_n_ids", {})
	team_kill_xp = maxi(0, int(data.get("team_kill_xp", 0)))
	bag_unlocked = clampi(int(data.get("bag_unlocked", 6)), 1, 8)
	# 阵营
	var factions: Array[String] = []
	for fa in data.get("active_factions", []):
		factions.append(String(fa))
	if not factions.is_empty():
		active_factions = factions
	# 网格
	var g_arr: Array = data.get("grid", [])
	for i in range(mini(9, g_arr.size())):
		var gd: Dictionary = g_arr[i]
		grid[i]["unlocked"] = bool(gd.get("unlocked", grid[i]["unlocked"]))
		var ud: Dictionary = gd.get("unit", {})
		grid[i]["unit"] = _unpack_unit(ud, i) if not ud.is_empty() else null
	# 背包
	bag_items.clear()
	for ud in data.get("bag", []):
		var u: Dictionary = _unpack_unit(ud, -1)
		if not u.is_empty():
			bag_items.append(u)
	# 商店槽（按 id 重建）
	shop_slots.clear()
	for sid in data.get("shop_slots", []):
		var cfg: Dictionary = GameData.unit(String(sid))
		shop_slots.append(cfg if not cfg.is_empty() else null)
	profile_dirty = true
	_build_profile()
	refresh_synergy()
	changed.emit()
	return true

func delete_save() -> void:
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE_PATH))
