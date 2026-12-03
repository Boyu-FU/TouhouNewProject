extends Control
class_name GameUI
## 全屏自定义 UI：顶栏 / 商店 / 背包 / 羁绊 / 弹窗，所有控件由 _draw 绘制
## 交互通过 _draw 阶段登记的热区列表 hot 统一命中

signal restart_requested

var engine: GameEngine
var battle: BattleView
var font: Font
var hot: Array[Dictionary] = []
var modal: String = ""
var title_active: bool = true
var tutorial_page: int = 0
var selected_bag: int = -1
var selected_uid: int = 0
var hover_id: String = ""
var portrait_cache: Dictionary = {}
var key_tex: Texture2D
var banner_text: String = ""
var banner_left: float = 0.0
var toast_text: String = ""
var toast_left: float = 0.0
var t: float = 0.0
var skip_tutorial: bool = false

const PANEL_BG := Color("#fffdf6")
const PANEL_BORDER := Color("#4a3525")
const GOLD := Color("#a87500")
const PINK := Color("#ff6b9d")

func setup(e: GameEngine, b: BattleView) -> void:
	engine = e
	battle = b
	font = load("res://assets/fonts/NotoSansSC-VF.ttf")
	key_tex = load("res://assets/art/key_visual.webp")
	mouse_filter = Control.MOUSE_FILTER_STOP

func show_banner(text: String) -> void:
	banner_text = text
	banner_left = 3.0

func show_toast(text: String) -> void:
	toast_text = text
	toast_left = 2.2

func close_modal() -> void:
	if modal == "tutorial":
		Settings.mark_tutorial_seen()
	modal = ""

func _process(delta: float) -> void:
	t += delta
	banner_left = maxf(0.0, banner_left - delta)
	toast_left = maxf(0.0, toast_left - delta)
	queue_redraw()

func _view_scale() -> Vector2:
	var vp: Vector2 = get_viewport_rect().size
	return Vector2(vp.x / 1280.0, vp.y / 720.0)

func _local_pos(p: Vector2) -> Vector2:
	return p / _view_scale()

func _draw() -> void:
	hot.clear()
	if engine == null:
		return
	draw_set_transform(Vector2.ZERO, 0.0, _view_scale())
	if title_active:
		_draw_title()
		if modal != "":
			_draw_modal()
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		return
	_draw_top_bar()
	_draw_battle_frame()
	_draw_shop()
	_draw_bag()
	_draw_synergies()
	_draw_footer()
	_draw_banner()
	if modal != "":
		_draw_modal()
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

# ------------------------------------------------------------------
# 基础绘制工具
# ------------------------------------------------------------------
func _style(bg: Color, border: Color, radius: int) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 4
	return sb

func _panel(r: Rect2, bg: Color = PANEL_BG, border: Color = PANEL_BORDER) -> void:
	draw_style_box(_style(bg, border, 10), r)

func _button(id: String, r: Rect2, text: String, enabled: bool = true, accent: Color = GOLD) -> void:
	hot.append({"id": id, "rect": r, "enabled": enabled})
	var hover: bool = hover_id == id and enabled
	var bg: Color = accent.darkened(0.55) if enabled else Color("#e8deca")
	if hover:
		bg = bg.lightened(0.18)
	draw_style_box(_style(bg, accent if enabled else Color("#c9bba2"), 7), r)
	var col: Color = Color("#fff6d8") if enabled else Color("#6b5a48")
	draw_string(font, Vector2(r.position.x + 10, r.position.y + r.size.y * 0.5 + 6), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, col)

func _text(pos: Vector2, text: String, size: int = 16, col: Color = Color.WHITE) -> void:
	draw_string(font, pos, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, col)

func _wrapped(pos: Vector2, text: String, width: float, size: int, col: Color, max_lines: int = 4) -> void:
	var line: String = ""
	var y: float = pos.y
	var lines: int = 0
	for ch in text:
		var test: String = line + String(ch)
		if font.get_string_size(test, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x > width and not line.is_empty():
			_text(Vector2(pos.x, y), line, size, col)
			y += size + 5
			lines += 1
			line = String(ch)
			if lines >= max_lines - 1:
				break
		else:
			line = test
	if lines < max_lines and not line.is_empty():
		_text(Vector2(pos.x, y), line, size, col)

func _portrait(id: String) -> Texture2D:
	if portrait_cache.has(id):
		return portrait_cache[id]
	var path: String = GameData.portrait_path(id)
	var tex: Texture2D = null
	if not path.is_empty() and ResourceLoader.exists(path):
		tex = load(path) as Texture2D
	portrait_cache[id] = tex
	return tex

func _draw_portrait(id: String, r: Rect2, border: Color) -> void:
	var tex: Texture2D = _portrait(id)
	if tex == null:
		draw_style_box(_style(Color("#282d4a"), border, 6), r)
		_text(r.position + Vector2(10, r.size.y * 0.5 + 6), "?", 22, border)
		return
	draw_texture_rect_region(tex, r, _centered_crop(tex, r.size))
	draw_rect(r, border, false, 2.0)

func _centered_crop(tex: Texture2D, dst_size: Vector2) -> Rect2:
	# 以角色所在的画面中轴为中心裁剪，避免只取到左上角空白
	var sw: float = float(tex.get_width())
	var sh: float = float(tex.get_height())
	if sw <= 0.0 or sh <= 0.0:
		return Rect2(0, 0, sw, sh)
	var ratio: float = dst_size.x / maxf(1.0, dst_size.y)
	var crop_w: float = mini(sw, sh * ratio)
	var crop_h: float = mini(sh, sw / ratio)
	var x: float = (sw - crop_w) * 0.5
	var y: float = (sh - crop_h) * 0.18
	return Rect2(x, y, crop_w, crop_h)

# ------------------------------------------------------------------
# 标题界面
# ------------------------------------------------------------------
func _draw_title() -> void:
	if key_tex != null:
		draw_texture_rect_region(key_tex, Rect2(0, 0, 1280, 720), Rect2(11, 0, 2730, 1536), Color(1, 1, 1, 1))
	else:
		draw_rect(Rect2(0, 0, 1280, 720), Color("#7cc9ee"))
	for i in range(20):
		var y: float = 300.0 + float(i) * 21.0
		draw_rect(Rect2(0, y, 1280, 22), Color(0.03, 0.04, 0.10, 0.035 * float(i)))
	draw_rect(Rect2(60, 150, 560, 230), Color(0.05, 0.06, 0.13, 0.72))
	draw_rect(Rect2(60, 150, 560, 230), Color("#ffd93d"), false, 2.0)
	_text(Vector2(90, 210), "幻想乡循环圈", 62, Color("#ffd93d"))
	_text(Vector2(96, 268), "TOUHOU LOOP TD  ·  GODOT EDITION", 20, Color("#ffe9a8"))
	_text(Vector2(96, 312), "环形跑道 · 自走棋商店 · 3×3 阵眼", 19, Color("#ffe9a8"))
	_text(Vector2(96, 344), "50 波结界 · 75 位角色 · Windows / Android", 16, Color("#dfe4ff"))
	_button("start_game", Rect2(90, 560, 250, 58), "开始游戏", true, Color("#ef476f"))
	_button("global_settings", Rect2(360, 560, 200, 58), "总设置", true, Color("#8be9fd"))
	_text(Vector2(92, 646), "非商业同人练习作品 · 原作版权归 ZUN", 14, Color("#ffe9a8"))

# ------------------------------------------------------------------
# 顶栏
# ------------------------------------------------------------------
func _draw_top_bar() -> void:
	var bar := Rect2(0, 0, 1280, 70)
	draw_rect(bar, Color("#fffaf0"))
	draw_rect(Rect2(0, 68, 1280, 2), PINK)
	_text(Vector2(22, 30), "幻想乡循环圈", 27, GOLD)
	_text(Vector2(24, 55), "独立版 · Windows / Android", 12, Color("#6b5a48"))
	var stats: Array[String] = [
		"波次  %d / %d" % [engine.wave, GameData.TOTAL_WAVES],
		"金币  %d G" % engine.gold,
		"场上  %d / %d" % [engine.enemies.size(), GameData.MAX_MONSTERS],
		"背包  %d / %d" % [engine.bag_items.size(), engine.bag_unlocked],
	]
	for i in range(stats.size()):
		var x: float = 300.0 + float(i) * 170.0
		_text(Vector2(x, 32), stats[i], 18, Color("#3b2a20"))
	_button("pause", Rect2(1018, 16, 80, 38), "暂停" if not engine.paused else "继续", true, Color("#ff9f1c"))
	_button("help", Rect2(1108, 16, 60, 38), "?", true, Color("#8be9fd"))
	_button("game_settings", Rect2(1178, 16, 86, 38), "游戏设置", true, Color("#65d6ad"))

func _draw_battle_frame() -> void:
	var r := Rect2(18, 74, 812, 612)
	draw_style_box(_style(Color(0, 0, 0, 0), Color("#4a3525"), 12), r)
	_text(Vector2(28, 92), "环形跑道 · 3×3 阵眼", 13, Color("#6b5a48"))

# ------------------------------------------------------------------
# 商店
# ------------------------------------------------------------------
func _draw_shop() -> void:
	var panel := Rect2(842, 74, 420, 612)
	_panel(panel)
	_text(Vector2(856, 99), "商店  Lv.%d" % engine.shop_level, 20, GOLD)
	_text(Vector2(1050, 99), "刷新 %dG" % engine.refresh_cost, 14, Color("#b5456b"))
	for i in range(3):
		var r := Rect2(854 + float(i) * 134, 112, 128, 164)
		var cfg: Variant = engine.shop_slots[i] if i < engine.shop_slots.size() else null
		var rarity: String = String(cfg.get("rarity", "")) if cfg != null else ""
		var border: Color = GameData.color_for_rarity(rarity) if cfg != null else Color("#d8c9ad")
		draw_style_box(_style(Color("#fffdf6"), border, 8), r)
		if cfg == null:
			_text(r.position + Vector2(34, 86), "已售出", 15, Color("#8a7a68"))
			continue
		hot.append({"id": "buy_%d" % i, "rect": r, "enabled": true})
		var id: String = String(cfg.get("id", ""))
		_draw_portrait(id, Rect2(r.position.x + 4, r.position.y + 4, 120, 92), border)
		_text(Vector2(r.position.x + 6, r.position.y + 108), String(cfg.get("name", "")), 13, Color("#3b2a20"))
		var faction: String = GameData.faction_name(String(cfg.get("faction", "")))
		_text(Vector2(r.position.x + 6, r.position.y + 127), "%s · %s" % [rarity, faction], 11, border)
		_text(Vector2(r.position.x + 6, r.position.y + 146), "%d G" % int(cfg.get("basePrice", 0)), 15, GOLD)
		if hover_id == "buy_%d" % i:
			draw_rect(r, Color(1, 1, 1, 0.08))
	_button("refresh", Rect2(854, 284, 126, 34), "刷新 %dG" % engine.refresh_cost, engine.gold >= engine.refresh_cost, Color("#65d6ad"))
	var up_cost: int = 0
	if engine.shop_level < 5:
		up_cost = [0, 300, 600, 1000, 1500][engine.shop_level]
	_button("upgrade_shop", Rect2(988, 284, 126, 34), "升级 %dG" % up_cost if engine.shop_level < 5 else "已满级", engine.shop_level < 5 and engine.gold >= up_cost, Color("#9b5de5"))
	_button("pity", Rect2(1122, 284, 116, 34), "追求", not engine.pity_target.is_empty(), Color("#ff9f1c"))

# ------------------------------------------------------------------
# 背包
# ------------------------------------------------------------------
func _draw_bag() -> void:
	_text(Vector2(856, 336), "背包", 20, GOLD)
	_text(Vector2(1080, 338), "点击选中 → 点击阵眼部署", 11, Color("#6b5a48"))
	for i in range(8):
		var col: int = i % 4
		var row: int = i / 4
		var r := Rect2(854 + float(col) * 102, 356 + float(row) * 70, 96, 62)
		var unlocked: bool = i < engine.bag_unlocked
		var item: Dictionary = {}
		if unlocked and i < engine.bag_items.size():
			item = engine.bag_items[i]
		var rarity: String = String(item.get("cfg", {}).get("rarity", ""))
		var border: Color = GameData.color_for_rarity(rarity) if not item.is_empty() else Color("#d8c9ad")
		draw_style_box(_style(Color("#fffdf6") if unlocked else Color("#efe4cf"), border, 7), r)
		if not unlocked:
			_text(r.position + Vector2(22, 38), "锁定", 14, Color("#8a7a68"))
			continue
		if item.is_empty():
			continue
		hot.append({"id": "bag_%d" % i, "rect": r, "enabled": true})
		if selected_bag == i:
			draw_rect(r, GOLD, false, 3.0)
		var cfg: Dictionary = item["cfg"]
		_draw_portrait(String(cfg.get("id", "")), Rect2(r.position.x + 3, r.position.y + 3, 34, 56), border)
		_text(Vector2(r.position.x + 42, r.position.y + 20), String(cfg.get("name", "")).substr(0, 5), 12, Color("#3b2a20"))
		var lv: String = ""
		if rarity == "N_STACK":
			lv = "x%d" % int(item["stacks"])
		else:
			lv = "%d★" % int(item["level"]) if rarity == "R" or rarity == "SR" else "Lv.%d" % int(item["level"])
		_text(Vector2(r.position.x + 42, r.position.y + 42), lv, 13, border)
	_button("expand_bag", Rect2(854, 502, 192, 34), "扩容" if engine.bag_unlocked < 8 else "已满", engine.bag_unlocked < 8, Color("#ff9f1c"))
	_button("start_wave", Rect2(1054, 502, 184, 34), "立即开波", not engine.wave_active and not engine.ended, Color("#4ade80"))

# ------------------------------------------------------------------
# 羁绊
# ------------------------------------------------------------------
func _draw_synergies() -> void:
	_text(Vector2(856, 554), "羁绊", 20, GOLD)
	var shown: int = 0
	for i in range(GameData.FACTION_ORDER.size()):
		var f: String = GameData.FACTION_ORDER[i]
		var tier: int = int(engine.synergy_tiers.get(f, 0)) if engine.synergy_tiers.size() > 0 else 0
		if tier <= 0:
			continue
		var col: int = shown % 2
		var row: int = shown / 2
		var r := Rect2(854 + float(col) * 204, 576 + float(row) * 30, 198, 26)
		var fc: Color = GameData.color_for_faction(f)
		draw_style_box(_style(Color(fc.r * 0.22, fc.g * 0.22, fc.b * 0.22, 0.95), fc, 5), r)
		_text(Vector2(r.position.x + 8, r.position.y + 18), "%s  %d档" % [GameData.faction_name(f), tier], 13, Color("#3b2a20"))
		hot.append({"id": "pity_%s" % f, "rect": r, "enabled": true})
		shown += 1
		if shown >= 8:
			break
	if shown == 0:
		_text(Vector2(856, 582), "尚无羁绊：部署 3 星同名角色", 13, Color("#7a6a58"))

func _draw_footer() -> void:
	draw_rect(Rect2(0, 690, 1280, 30), Color("#fffaf0"))
	_text(Vector2(24, 711), "操作：商店买卡 → 点背包选中 → 点阵眼部署；三张同名可三合一；四角封印需金币或 Boss 震碎。", 13, Color("#6b5a48"))

func _draw_banner() -> void:
	if banner_left > 0.0:
		var a: float = clampf(banner_left / 0.6, 0.0, 1.0)
		var w: float = minf(520.0, float(banner_text.length()) * 19.0 + 60.0)
		var r := Rect2(640.0 - w * 0.5, 108, w, 42)
		draw_style_box(_style(Color(1, 0.96, 0.86, 0.94 * a), Color("#c89100"), 10), r)
		_text(Vector2(r.position.x + 16, r.position.y + 28), banner_text, 19, Color(0.29, 0.21, 0.15, a))
	if toast_left > 0.0:
		var a2: float = clampf(toast_left / 0.6, 0.0, 1.0)
		draw_style_box(_style(Color(1, 0.95, 0.9, 0.94 * a2), Color("#d6496b"), 8), Rect2(380, 626, 520, 36))
		_text(Vector2(396, 651), toast_text, 16, Color(0.29, 0.21, 0.15, a2))

# ------------------------------------------------------------------
# 弹窗
# ------------------------------------------------------------------
func _dim() -> void:
	draw_rect(Rect2(0, 0, 1280, 720), Color(0, 0, 0, 0.66))

func _draw_modal() -> void:
	_dim()
	match modal:
		"detail": _draw_detail()
		"replace": _draw_replace()
		"tutorial": _draw_tutorial()
		"global_settings": _draw_global_settings()
		"game_settings": _draw_game_settings()
		"gameover": _draw_gameover()

func _draw_detail() -> void:
	var r := Rect2(360, 110, 560, 500)
	_panel(r, Color("#fffdf6"), GOLD)
	var u: Dictionary = {}
	for c in engine.grid:
		var candidate: Variant = c["unit"]
		if candidate != null and int(candidate["uid"]) == selected_uid:
			u = candidate
			break
	if u.is_empty():
		for b in engine.bag_items:
			if int(b["uid"]) == selected_uid:
				u = b
				break
	if u.is_empty():
		modal = ""
		return
	var cfg: Dictionary = u["cfg"]
	var rarity: String = String(cfg.get("rarity", ""))
	var border: Color = GameData.color_for_rarity(rarity)
	_draw_portrait(String(cfg.get("id", "")), Rect2(380, 130, 150, 190), border)
	_text(Vector2(548, 148), String(cfg.get("name", "")), 26, GOLD)
	_text(Vector2(548, 180), "%s · %s" % [GameData.faction_name(String(cfg.get("faction", ""))), rarity], 16, border)
	_text(Vector2(548, 208), "攻击 %d   射程 %d   攻速 %.1f" % [engine.current_attack(u), int(cfg.get("range", 0)), float(cfg.get("attackSpeed", 1))], 15, Color("#4a3525"))
	var extra: String = ""
	if rarity == "N_STACK":
		extra = "层数 %d / 10" % int(u["stacks"])
	elif rarity == "R" or rarity == "SR":
		extra = "星级 %d / 3" % int(u["level"])
	else:
		extra = "等级 %d   击杀 %d / %d" % [int(u["level"]), int(u["kills"]), int(u["next_at"])]
	_text(Vector2(548, 232), extra, 15, Color("#2f7d5b"))
	_text(Vector2(548, 262), "技能", 18, GOLD)
	var sy: float = 288.0
	for skill in cfg.get("skills", []):
		if sy > 372.0:
			break
		_text(Vector2(548, sy), String(skill.get("name", "")), 14, Color("#8be9fd"))
		_wrapped(Vector2(620, sy), String(skill.get("description", "")), 270, 12, Color("#5b4a3c"), 2)
		sy += 34.0
	var cell_idx: int = int(u.get("grid", -1))
	if cell_idx >= 0:
		_button("priority", Rect2(380, 402, 160, 34), "索敌：" + _priority_name(String(u.get("priority", "front"))), true, Color("#8be9fd"))
		_button("ultmode", Rect2(548, 402, 160, 34), "大招：" + ("自动" if String(u.get("ult_mode", "auto")) == "auto" else "保留"), true, Color("#c8b6ff"))
		_button("sell", Rect2(716, 402, 180, 34), "出售 +%dG" % engine.sell_value(u), true, Color("#ff9f1c"))
	else:
		_button("deploy", Rect2(380, 402, 160, 34), "部署到选中阵眼", selected_bag >= 0, Color("#4ade80"))
		_button("sell_bag", Rect2(548, 402, 160, 34), "出售 +%dG" % engine.sell_value(u), true, Color("#ff9f1c"))
	_text(Vector2(380, 462), "提示：R/SR 三张同名自动合成升星；N 杂卡按层叠加。", 13, Color("#6b5a48"))
	_button("close_modal", Rect2(780, 510, 108, 36), "关闭", true, Color("#65d6ad"))

func _priority_name(p: String) -> String:
	match p:
		"strongest": return "最强"
		"lowestHp": return "残血"
	return "最前"

func _draw_replace() -> void:
	var r := Rect2(370, 190, 540, 300)
	_panel(r, Color("#fff4e2"), PINK)
	_text(Vector2(400, 232), "买一锁全 · 核心抉择", 26, GOLD)
	_wrapped(Vector2(400, 272), "购入 N-可升级自机后，本局商店永久不再出现任何 N-核心卡。是否让它替换中央阵眼的博丽灵梦？现有核心经验将被继承。", 470, 15, Color("#4a3525"), 3)
	var cfg: Dictionary = engine.pending_replace
	if not cfg.is_empty():
		_draw_portrait(String(cfg.get("id", "")), Rect2(404, 330, 90, 112), GameData.color_for_rarity(String(cfg.get("rarity", ""))))
		_text(Vector2(510, 350), String(cfg.get("name", "")), 21, Color("#3b2a20"))
		_text(Vector2(510, 382), "保留本局击杀经验", 14, Color("#2f7d5b"))
	_button("confirm_replace", Rect2(404, 452, 200, 36), "替换核心", true, Color("#ef476f"))
	_button("cancel_replace", Rect2(642, 452, 200, 36), "放弃并销毁", true, Color("#65d6ad"))

func _draw_tutorial() -> void:
	var r := Rect2(330, 130, 620, 450)
	_panel(r, Color("#fffdf6"), Color("#8be9fd"))
	_text(Vector2(360, 168), "玩法引导  %d / 3" % (tutorial_page + 1), 24, GOLD)
	var lines: Array[String] = [
		"环形跑道 + 自走棋商店 + 3×3 阵眼。\n敌人绕满一圈或场上同时出现 30 只即判负。\n开局灵梦免费坐镇中央阵眼。\n\n点击商店卡片购买，点击背包卡片选中，再点击战场阵眼部署。",
		"买下任意 N-可升级自机会触发「买一锁全」：\n本局商店永久只卖 N-杂卡与势力 R/SR。\n\nR/SR 三张同名自动合成升星，3 星才计入羁绊；\nN 杂卡按层叠加，最多 10 层。",
		"四角阵眼默认封印，可用金币解开，或等待每 10 波 Boss 震碎。\n\n羁绊按 3 / 4 / 6 / 7 档提供全队加成。\n「游戏设置」里可切换速度、音乐与自动开波。\n\n准备好了就点击开始。",
	]
	_wrapped(Vector2(360, 215), lines[clampi(tutorial_page, 0, 2)], 560, 17, Color("#4a3525"), 12)
	if tutorial_page < 2:
		_button("tutorial_next", Rect2(700, 522, 200, 38), "下一页", true, Color("#65d6ad"))
	else:
		_button("tutorial_close", Rect2(700, 522, 200, 38), "开始游戏", true, Color("#ef476f"))

func _draw_global_settings() -> void:
	var r := Rect2(320, 78, 640, 566)
	_panel(r, Color("#fffdf6"), Color("#8be9fd"))
	_text(Vector2(350, 118), "总设置", 28, GOLD)
	_text(Vector2(350, 150), "语言、分辨率、窗口模式等全局选项；修改后自动保存。", 14, Color("#6b5a48"))
	_text(Vector2(350, 190), "语言", 19, GOLD)
	_button("lang_zh", Rect2(470, 172, 220, 36), "简体中文（当前唯一）", true, Color("#8be9fd"))
	_text(Vector2(350, 242), "分辨率  ·  当前 %s" % Settings.resolution_text(), 19, GOLD)
	for i in range(Settings.OPTIONS.size()):
		var col: int = i % 3
		var row: int = i / 3
		var opt: Vector2i = Settings.OPTIONS[i]
		var label: String = "%dx%d" % [opt.x, opt.y]
		if i == Settings.index:
			label += " ✓"
		var b := Rect2(350 + float(col) * 196, 258 + float(row) * 48, 180, 40)
		_button("res_%d" % i, b, label, true, Color("#8be9fd") if i == Settings.index else Color("#4a3525"))
	_text(Vector2(350, 370), "窗口模式", 19, GOLD)
	for i in range(Settings.WINDOW_MODES.size()):
		var label2: String = Settings.WINDOW_MODES[i]
		if i == Settings.window_mode:
			label2 += " ✓"
		var b2 := Rect2(350 + float(i) * 196, 388, 180, 40)
		_button("win_%d" % i, b2, label2, true, Color("#8be9fd") if i == Settings.window_mode else Color("#4a3525"))
	_text(Vector2(350, 456), "玩法引导", 19, GOLD)
	_button("view_tutorial", Rect2(350, 472, 280, 40), "重新查看玩法引导", true, Color("#ff9f1c"))
	_text(Vector2(350, 530), "横屏 16:9；Android 端按设备屏幕等比缩放。", 13, Color("#6b5a48"))
	_button("close_modal", Rect2(800, 586, 120, 38), "关闭", true, Color("#65d6ad"))

func _draw_game_settings() -> void:
	var r := Rect2(360, 130, 560, 460)
	_panel(r, Color("#fffdf6"), Color("#65d6ad"))
	_text(Vector2(390, 170), "游戏设置", 28, GOLD)
	_text(Vector2(390, 204), "仅影响本局运行的选项。", 14, Color("#6b5a48"))
	_text(Vector2(390, 244), "背景音乐", 19, GOLD)
	_button("music_toggle", Rect2(520, 226, 180, 38), "音乐：" + ("开" if Settings.music_enabled else "关"), true, Color("#9b5de5"))
	for i in range(3):
		var labels: Array[String] = ["低", "中", "高"]
		var active: bool = absf(Settings.music_volume - [0.25, 0.6, 1.0][i]) < 0.18
		_button("music_vol_%d" % i, Rect2(390 + float(i) * 106, 274, 96, 36), labels[i], true, Color("#9b5de5") if active else Color("#4a3525"))
	_text(Vector2(390, 338), "游戏速度", 19, GOLD)
	_button("speed_1", Rect2(520, 320, 80, 38), "1x", true, Color("#65d6ad") if engine.speed == 1 else Color("#4a3525"))
	_button("speed_2", Rect2(610, 320, 80, 38), "2x", true, Color("#65d6ad") if engine.speed == 2 else Color("#4a3525"))
	_text(Vector2(390, 392), "波次节奏", 19, GOLD)
	_button("auto_wave", Rect2(520, 374, 180, 38), "自动开波：" + ("开" if engine.auto_next else "关"), true, Color("#ff9f1c"))
	_button("close_modal", Rect2(760, 526, 120, 38), "返回", true, Color("#65d6ad"))

func _draw_gameover() -> void:
	var r := Rect2(350, 170, 580, 380)
	_panel(r, Color("#fffdf6"), GOLD)
	if key_tex != null:
		draw_texture_rect_region(key_tex, Rect2(356, 176, 568, 368), Rect2(352, 0, 2048, 1536), Color(1, 1, 1, 0.22))
	var win: bool = bool(engine.stats.get("win", false))
	_text(Vector2(380, 210), "50 波结界守住了！" if win else "结界崩溃", 30, Color("#4ade80") if win else Color("#ef476f"))
	_text(Vector2(380, 256), "到达波次  %d" % engine.wave, 19, Color("#3b2a20"))
	_text(Vector2(380, 288), "击杀  %d    漏怪  %d" % [int(engine.stats["kills"]), int(engine.stats["leaks"])], 17, Color("#4a3525"))
	_text(Vector2(380, 318), "有效伤害  %d    额外金币  %dG" % [int(engine.stats["effective_damage"]), int(engine.stats["extra_gold"])], 17, Color("#4a3525"))
	_text(Vector2(380, 348), "控场 %.1fs    辅助 %.0f    MVP %s" % [float(engine.stats["control_seconds"]), float(engine.stats["support_value"]), String(engine.stats["mvp"])], 17, Color("#4a3525"))
	_button("restart", Rect2(380, 400, 200, 40), "再来一局", true, Color("#ef476f"))
	_button("close_modal", Rect2(610, 400, 200, 40), "查看战场", true, Color("#65d6ad"))

# ------------------------------------------------------------------
# 输入
# ------------------------------------------------------------------
func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		var pos: Vector2 = _local_pos((event as InputEventMouseMotion).position)
		var found: String = ""
		for h in hot:
			if not bool(h["enabled"]):
				continue
			if Rect2(h["rect"]).has_point(pos):
				found = String(h["id"])
				break
		if found != hover_id:
			hover_id = found
			if battle != null:
				battle.hover_cell = battle.cell_at(pos) if Rect2(24, 80, 800, 600).has_point(pos) else -1
			queue_redraw()
		return
	if not (event is InputEventMouseButton):
		return
	var mb: InputEventMouseButton = event
	if not mb.pressed or mb.button_index != MOUSE_BUTTON_LEFT:
		return
	var p: Vector2 = _local_pos(mb.position)
	if title_active:
		if modal != "":
			_handle_modal_click(p)
			return
		for h in hot:
			if Rect2(h["rect"]).has_point(p):
				_handle_action(String(h["id"]))
				return
		return
	if modal != "":
		_handle_modal_click(p)
		return
	for h in hot:
		if not bool(h["enabled"]):
			continue
		if Rect2(h["rect"]).has_point(p):
			_handle_action(String(h["id"]))
			return
	if Rect2(24, 80, 800, 600).has_point(p) and battle != null:
		var cell: int = battle.cell_at(p)
		if cell >= 0:
			if selected_bag >= 0:
				if engine.deploy(selected_bag, cell):
					selected_bag = -1
					battle.selected_cell = cell
					return
			battle.selected_cell = cell
			var u: Variant = engine.grid[cell]["unit"]
			if u != null:
				selected_uid = int(u["uid"])
				modal = "detail"
		else:
			battle.selected_cell = -1

func _handle_action(id: String) -> void:
	match id:
		"pause":
			engine.paused = not engine.paused
		"help":
			modal = "tutorial"
			tutorial_page = 0
		"game_settings":
			modal = "game_settings"
		"global_settings":
			modal = "global_settings"
		"start_game":
			title_active = false
			if not skip_tutorial and not Settings.tutorial_seen:
				modal = "tutorial"
				tutorial_page = 0
		"refresh":
			engine.refresh_shop()
		"upgrade_shop":
			engine.upgrade_shop()
		"pity":
			var id_cfg: String = _first_shop_rsr_id()
			if not id_cfg.is_empty():
				engine.set_pity_target(id_cfg)
		"expand_bag":
			engine.expand_bag()
		"start_wave":
			engine.start_next_wave()
		_:
			if id.begins_with("res_"):
				Settings.select(int(id.substr(4)))
			elif id.begins_with("win_"):
				Settings.set_window_mode(int(id.substr(4)))
			elif id.begins_with("music_vol_"):
				var vols: Array[float] = [0.25, 0.6, 1.0]
				Settings.set_music(Settings.music_enabled, vols[clampi(int(id.substr(10)), 0, 2)])
			elif id == "music_toggle":
				Settings.set_music(not Settings.music_enabled)
			elif id.begins_with("speed_"):
				engine.speed = int(id.substr(6))
			elif id == "auto_wave":
				engine.auto_next = not engine.auto_next
			elif id == "view_tutorial":
				modal = "tutorial"
				tutorial_page = 0
			elif id.begins_with("buy_"):
				engine.buy_card(int(id.substr(4)))
			elif id.begins_with("bag_"):
				var idx: int = int(id.substr(4))
				selected_bag = -1 if selected_bag == idx else idx
				var u: Dictionary = engine.bag_items[idx] if idx < engine.bag_items.size() else {}
				if not u.is_empty():
					selected_uid = int(u["uid"])
					modal = "detail"
			elif id.begins_with("pity_"):
				var faction: String = id.substr(5)
				for u2 in GameData.unit_list:
					if u2.get("faction") == faction and (u2.get("rarity") == "R" or u2.get("rarity") == "SR"):
						engine.set_pity_target(String(u2.get("id", "")))
						break
	queue_redraw()

func _first_shop_rsr_id() -> String:
	for cfg in engine.shop_slots:
		if cfg != null and (cfg.get("rarity") == "R" or cfg.get("rarity") == "SR"):
			return String(cfg.get("id", ""))
	for cfg in GameData.unit_list:
		if cfg.get("rarity") == "R" and engine.seen_ids.has(cfg.get("id")):
			return String(cfg.get("id", ""))
	return ""

func _handle_modal_click(p: Vector2) -> void:
	for h in hot:
		if not bool(h["enabled"]):
			continue
		if not Rect2(h["rect"]).has_point(p):
			continue
		var id: String = String(h["id"])
		match id:
			"close_modal":
				close_modal()
			"tutorial_next":
				tutorial_page = mini(tutorial_page + 1, 2)
			"tutorial_close":
				close_modal()
			"confirm_replace":
				engine.confirm_replace()
				modal = ""
			"cancel_replace":
				engine.cancel_replace()
				modal = ""
			"restart":
				modal = ""
				restart_requested.emit()
			"sell":
				for c in engine.grid:
					var u: Variant = c["unit"]
					if u != null and int(u["uid"]) == selected_uid:
						engine.sell_cell(int(c["index"]))
						break
				modal = ""
			"sell_bag":
				for i in range(engine.bag_items.size()):
					if int(engine.bag_items[i]["uid"]) == selected_uid:
						engine.sell_bag(i)
						break
				modal = ""
			"priority":
				var u2: Dictionary = _find_selected_unit()
				if not u2.is_empty():
					u2["priority"] = "strongest" if u2["priority"] == "front" else ("lowestHp" if u2["priority"] == "strongest" else "front")
			"ultmode":
				var u3: Dictionary = _find_selected_unit()
				if not u3.is_empty():
					u3["ult_mode"] = "hold" if u3["ult_mode"] == "auto" else "auto"
			"deploy":
				if selected_bag >= 0 and battle != null and battle.selected_cell >= 0:
					if engine.deploy(selected_bag, battle.selected_cell):
						selected_bag = -1
						modal = ""
			_:
				if id.begins_with("res_"):
					Settings.select(int(id.substr(4)))
				elif id.begins_with("win_"):
					Settings.set_window_mode(int(id.substr(4)))
				elif id.begins_with("music_vol_"):
					var vols: Array[float] = [0.25, 0.6, 1.0]
					Settings.set_music(Settings.music_enabled, vols[clampi(int(id.substr(10)), 0, 2)])
				elif id == "music_toggle":
					Settings.set_music(not Settings.music_enabled)
				elif id.begins_with("speed_"):
					engine.speed = int(id.substr(6))
				elif id == "auto_wave":
					engine.auto_next = not engine.auto_next
				elif id == "view_tutorial" or id == "help":
					modal = "tutorial"
					tutorial_page = 0
		return
	if modal == "detail":
		modal = ""

func _find_selected_unit() -> Dictionary:
	for c in engine.grid:
		var u: Variant = c["unit"]
		if u != null and int(u["uid"]) == selected_uid:
			return u
	for b in engine.bag_items:
		if int(b["uid"]) == selected_uid:
			return b
	return {}
