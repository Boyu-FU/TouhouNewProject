extends Node
## 全局只读数据表：由旧网页工程 src/data/*.ts 导出为 data/game_data.json
## 权威数值基线：docs/design/optimization-v3.8.md

const WORLD_W: float = 480.0
const WORLD_H: float = 360.0
const TRACK_LENGTH: float = 1478.4 # 1.76 * (480 + 360)
const CORE_INDEX: int = 4
const MAX_MONSTERS: int = 30 # 场上怪物上限（v4.7：达到即判负，怪物循环不再离场）
const TOTAL_WAVES: int = 50

const FACTION_ORDER: Array[String] = [
	"koumakyou", "youyoumu", "eiyashou", "fuujinroku", "chireiden",
	"seirensen", "shinreibyou", "kishinjou", "kanjuden", "sukima_neutral",
]
const TRACK_T: Array[float] = [0.0, 0.2, 0.23, 0.28, 0.48, 0.68, 0.72, 0.78, 1.0]
const TRACK_P: Array[Vector2] = [
	Vector2(0.50, 0.06), Vector2(0.94, 0.06), Vector2(0.94, 0.35),
	Vector2(0.94, 0.94), Vector2(0.50, 0.94), Vector2(0.06, 0.94),
	Vector2(0.06, 0.35), Vector2(0.06, 0.06), Vector2(0.50, 0.06),
]
const GRID_LAYOUT: Array[Vector2] = [
	Vector2(0.27, 0.27), Vector2(0.50, 0.27), Vector2(0.73, 0.27),
	Vector2(0.27, 0.50), Vector2(0.50, 0.50), Vector2(0.73, 0.50),
	Vector2(0.27, 0.73), Vector2(0.50, 0.73), Vector2(0.73, 0.73),
]

var units: Dictionary = {}
var unit_list: Array[Dictionary] = []
var enemies: Dictionary = {}
var waves: Array = []
var synergies: Dictionary = {}
var portraits: Dictionary = {}
var faction_names: Dictionary = {}
var loaded: bool = false

func _ready() -> void:
	load_data()

func load_data() -> void:
	if loaded:
		return
	var file := FileAccess.open("res://data/game_data.json", FileAccess.READ)
	if file == null:
		push_error("无法读取 data/game_data.json")
		return
	var json: Variant = JSON.parse_string(file.get_as_text())
	file.close()
	if typeof(json) != TYPE_DICTIONARY:
		push_error("game_data.json 解析失败")
		return
	var root: Dictionary = json
	var raw_units: Variant = root.get("units", [])
	if typeof(raw_units) == TYPE_ARRAY:
		for u in raw_units:
			unit_list.append(u)
		for u in unit_list:
			units[String(u.get("id", ""))] = u
	else:
		units = raw_units
		for key in units.keys():
			unit_list.append(units[key])
	var raw_enemies: Variant = root.get("enemies", {})
	enemies = raw_enemies if typeof(raw_enemies) == TYPE_DICTIONARY else {}
	waves = root.get("waves", [])
	synergies = root.get("synergies", {})
	portraits = root.get("portraits", {})
	faction_names = root.get("faction_names", {})
	loaded = true

func unit(id: String) -> Dictionary:
	return units.get(id, {})

func enemy_cfg(id: String) -> Dictionary:
	return enemies.get(id, {})

func wave_config(w: int) -> Dictionary:
	if w <= 0 or w > waves.size():
		return {}
	return waves[w - 1]

func wave_scale(w: int) -> float:
	return 1.0 + w * 0.03 + pow(float(w), 1.25) * 0.002

func synergy_text(faction: String, tier: int) -> String:
	var cfg: Dictionary = synergies.get(faction, {})
	if cfg.is_empty() or tier == 0:
		return ""
	match tier:
		3: return cfg.get("tier3Bonus", "")
		4: return cfg.get("tier4Bonus", "")
		6: return cfg.get("tier6Bonus", "")
		7: return cfg.get("tier7Ultimate", "")
	return ""

func portrait_path(unit_id: String) -> String:
	var manifest: Dictionary = portraits.get(unit_id, {})
	var path: String = manifest.get("portrait", "")
	if path.is_empty():
		return ""
	if path.begins_with("res://"):
		return path
	return "res://assets/art/" + path.trim_prefix("assets/")

func portrait_status(unit_id: String) -> String:
	var manifest: Dictionary = portraits.get(unit_id, {})
	return manifest.get("status", "pending")

func faction_name(id: String) -> String:
	return faction_names.get(id, id)

func track_pos(t: float) -> Vector2:
	var p: float = fposmod(t, 1.0)
	for i in range(TRACK_T.size() - 1):
		var a: float = TRACK_T[i]
		var b: float = TRACK_T[i + 1]
		if p >= a and p <= b:
			var seg: float = (p - a) / maxf(b - a, 0.0001)
			var n: Vector2 = TRACK_P[i].lerp(TRACK_P[i + 1], seg)
			return Vector2(n.x * WORLD_W, n.y * WORLD_H)
	return Vector2(TRACK_P[8].x * WORLD_W, TRACK_P[8].y * WORLD_H)

func grid_center(index: int) -> Vector2:
	var p: Vector2 = GRID_LAYOUT[clampi(index, 0, 8)]
	return Vector2(p.x * WORLD_W, p.y * WORLD_H)

func color_for_rarity(rarity: String) -> Color:
	match rarity:
		"N_STACK": return Color("#22C55E")
		"N_UPGRADE": return Color("#86EFAC")
		"R": return Color("#3B82F6")
		"SR": return Color("#F97316")
		"SSR": return Color("#EF4444")
	return Color.WHITE

func color_for_faction(faction: String) -> Color:
	match faction:
		"koumakyou": return Color("#ef476f")
		"youyoumu": return Color("#9b5de5")
		"eiyashou": return Color("#4cc9f0")
		"fuujinroku": return Color("#f5c842")
		"chireiden": return Color("#ff7b54")
		"seirensen": return Color("#65d6ad")
		"shinreibyou": return Color("#c8b6ff")
		"kishinjou": return Color("#ffd166")
		"kanjuden": return Color("#ef709d")
		"sukima_neutral": return Color("#adb5bd")
	return Color.WHITE

func color_from_hex(hex: String) -> Color:
	return Color(hex) if hex.begins_with("#") else Color.WHITE
