extends Node2D
class_name BattleView
## 战场绘制层：480×360 逻辑世界等比缩放，全部使用 Godot CanvasItem 绘制
## 美术基线：docs/design/optimization-v3.8.md §8 / docs/design/vfx-grammar.md

const RECT := Rect2(24, 80, 800, 600)
const SCALE: float = 800.0 / 480.0

var engine: GameEngine
var font: Font
var noise_tex: Texture2D
var portrait_cache: Dictionary = {}
var stars: Array[Vector2] = []
var t: float = 0.0
var selected_cell: int = -1
var hover_cell: int = -1

func setup(e: GameEngine) -> void:
	engine = e
	font = load("res://assets/fonts/NotoSansSC-VF.ttf")
	noise_tex = load("res://assets/art/bg/fractal_noise.webp")
	for _i in range(110):
		stars.append(Vector2(randf() * RECT.size.x, randf() * RECT.size.y * 0.62))

func to_screen(world: Vector2) -> Vector2:
	return RECT.position + world * SCALE

func to_world(screen: Vector2) -> Vector2:
	return (screen - RECT.position) / SCALE

func cell_at(screen: Vector2) -> int:
	var w: Vector2 = to_world(screen)
	for i in range(9):
		if w.distance_to(GameData.grid_center(i)) < 32.0:
			return i
	return -1

func _process(delta: float) -> void:
	t += delta
	queue_redraw()

func _view_scale() -> Vector2:
	var vp: Vector2 = get_viewport_rect().size
	return Vector2(vp.x / 1280.0, vp.y / 720.0)

func _draw() -> void:
	if engine == null:
		return
	draw_set_transform(Vector2.ZERO, 0.0, _view_scale())
	_draw_background()
	_draw_track()
	_draw_decorations()
	_draw_grid()
	_draw_enemies()
	_draw_summons()
	_draw_towers()
	_draw_projectiles()
	_draw_vfx()
	_draw_overlay()
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

func _draw_background() -> void:
	# 明亮蓝天（对齐旧网页版 #b9eaff → #7cc9ee）
	var bands: int = 30
	for i in range(bands):
		var c: Color = Color("#b9eaff").lerp(Color("#7cc9ee"), float(i) / float(bands))
		draw_rect(Rect2(RECT.position.x, RECT.position.y + float(i) * RECT.size.y / bands, RECT.size.x, RECT.size.y / bands + 2.0), c)
	for i in range(3):
		var cx: float = RECT.position.x + fmod(t * 16.0 + float(i) * 310.0, 900.0) - 60.0
		var cy: float = RECT.position.y + 22.0 + float(i) * 20.0
		draw_circle(Vector2(cx, cy), 12.0, Color(1, 1, 1, 0.8))
		draw_circle(Vector2(cx + 16, cy - 6), 17.0, Color(1, 1, 1, 0.8))
		draw_circle(Vector2(cx + 34, cy), 11.0, Color(1, 1, 1, 0.8))
	# 草地浮岛：侧面 + 顶面
	var pad: float = 8.0
	var depth: float = 16.0
	var island := Rect2(RECT.position.x + pad, RECT.position.y + pad, RECT.size.x - pad * 2.0, RECT.size.y - pad * 2.0 - depth)
	_draw_shadow(island.position + Vector2(island.size.x * 0.5, island.size.y + depth), island.size.x * 0.48, 10.0, Color(0, 0, 0, 0.16))
	draw_style_box(_panel_style(Color("#5aa84a"), Color("#4a3525"), 22), Rect2(island.position.x, island.position.y + depth, island.size.x, island.size.y))
	draw_style_box(_panel_style(Color("#9fdf72"), Color("#4a3525"), 22), island)
	var tile: float = 26.0
	var row: int = 0
	var gy: float = island.position.y + 8.0
	while gy < island.end.y - 10.0:
		var gx: float = island.position.x + 8.0 + (float(row % 2) * tile * 0.5)
		while gx < island.end.x - 12.0:
			draw_rect(Rect2(gx, gy, tile * 0.5, tile * 0.5), Color(1, 1, 1, 0.09))
			gx += tile
		gy += tile
		row += 1
	if noise_tex != null:
		draw_texture_rect(noise_tex, island, false, Color(1, 1, 1, 0.05))

func _track_points() -> PackedVector2Array:
	var pts := PackedVector2Array()
	for tt in GameData.TRACK_T:
		pts.append(to_screen(GameData.track_pos(tt)))
	return pts

func _shifted_points(pts: PackedVector2Array, offset: Vector2) -> PackedVector2Array:
	var out := PackedVector2Array()
	for p in pts:
		out.append(p + offset)
	return out

func _draw_track() -> void:
	# 明亮沙质传送带（对齐旧网页版）
	var pts: PackedVector2Array = _track_points()
	var ink: Color = Color("#4a3525")
	draw_polyline(_shifted_points(pts, Vector2(0, 16)), Color(0, 0, 0, 0.18), 54.0, true)
	draw_polyline(_shifted_points(pts, Vector2(0, 9)), Color("#9a6438"), 50.0, true)
	draw_polyline(_shifted_points(pts, Vector2(0, 5)), Color("#c98c4c"), 50.0, true)
	draw_polyline(pts, ink, 52.0, true)
	draw_polyline(pts, Color("#e8b46a"), 44.0, true)
	draw_polyline(pts, Color("#ffe6ae"), 34.0, true)
	draw_polyline(pts, Color(1, 1, 1, 0.35), 10.0, true)
	# 中线虚线
	for i in range(pts.size() - 1):
		var a: Vector2 = pts[i]
		var b: Vector2 = pts[i + 1]
		var segs: int = maxi(1, int(a.distance_to(b) / 20.0))
		for k in range(segs):
			if k % 2 == 0:
				draw_line(a.lerp(b, float(k) / float(segs)), a.lerp(b, float(k + 1) / float(segs)), Color("#a87035", 0.8), 2.0, true)
	# 路缘石与方向箭头
	for tt in [0.06, 0.18, 0.3, 0.44, 0.58, 0.7, 0.82, 0.94]:
		var p: Vector2 = to_screen(GameData.track_pos(tt))
		draw_style_box(_panel_style(Color("#fff3cf"), ink, 3), Rect2(p.x - 3, p.y - 3, 6, 6))
	for tt in [0.12, 0.26, 0.38, 0.52, 0.66, 0.8, 0.9]:
		var w1: Vector2 = GameData.track_pos(tt)
		var w2: Vector2 = GameData.track_pos(tt + 0.008)
		var dir: Vector2 = (w2 - w1).normalized()
		var p2: Vector2 = to_screen(w1)
		var n: Vector2 = Vector2(-dir.y, dir.x)
		draw_colored_polygon(PackedVector2Array([
			p2 + dir * 7.0, p2 - dir * 4.0 + n * 4.5, p2 - dir * 4.0 - n * 4.5,
		]), Color("#c87832", 0.85))
	# 入口魔法阵
	var entry: Vector2 = to_screen(GameData.track_pos(0.0))
	_draw_ring(entry, 24.0, Color("#f5c842", 0.75), 3.0)
	_draw_ring(entry, 16.0 + 2.0 * sin(t * 2.0), Color("#ff9f1c", 0.6), 2.0)

func _draw_decorations() -> void:
	var decor_t: Array[float] = [0.06, 0.13, 0.26, 0.34, 0.42, 0.55, 0.63, 0.75, 0.83, 0.92]
	for i in range(decor_t.size()):
		var tt: float = decor_t[i]
		var wp: Vector2 = GameData.track_pos(tt)
		var outward: Vector2 = (wp - Vector2(240, 180)).normalized()
		var sp: Vector2 = to_screen(wp) + outward * 44.0
		match i % 4:
			0: _draw_tree(sp, 1.0 + 0.12 * sin(t * 0.8 + i))
			1: _draw_mushroom(sp)
			2: _draw_lantern(sp)
			_: _draw_flower(sp, i)

func _draw_tree(pos: Vector2, s: float) -> void:
	_draw_shadow(pos + Vector2(0, 2), 14.0 * s, 5.0 * s, Color(0, 0, 0, 0.16))
	draw_rect(Rect2(pos.x - 3 * s, pos.y - 26 * s, 6 * s, 26 * s), Color("#9a6438"))
	draw_circle(pos + Vector2(0, -30 * s), 15 * s, Color("#4fa34a"))
	draw_circle(pos + Vector2(-9 * s, -22 * s), 11 * s, Color("#62bb52"))
	draw_circle(pos + Vector2(9 * s, -23 * s), 11 * s, Color("#78cf5f"))
	draw_circle(pos + Vector2(-5 * s, -35 * s), 4 * s, Color(1, 1, 1, 0.6))

func _draw_mushroom(pos: Vector2) -> void:
	draw_rect(Rect2(pos.x - 3, pos.y - 12, 6, 12), Color("#fff3d6"))
	draw_circle(pos + Vector2(0, -12), 10, Color("#ff6b6b"))
	draw_circle(pos + Vector2(-3, -14), 2, Color("#ffffff"))
	draw_circle(pos + Vector2(4, -11), 1.6, Color("#ffffff"))

func _draw_lantern(pos: Vector2) -> void:
	draw_rect(Rect2(pos.x - 2, pos.y - 24, 4, 24), Color("#4a3550"))
	var glow: float = 0.6 + 0.3 * sin(t * 3.0 + pos.x)
	draw_circle(pos + Vector2(0, -28), 12, Color(1, 0.75, 0.35, 0.12 * glow))
	draw_rect(Rect2(pos.x - 6, pos.y - 34, 12, 12), Color("#ffcf6b"))
	draw_rect(Rect2(pos.x - 8, pos.y - 36, 16, 3), Color("#7a3145"))
	draw_rect(Rect2(pos.x - 7, pos.y - 22, 14, 3), Color("#7a3145"))

func _draw_flower(pos: Vector2, seed: int) -> void:
	var col: Color = [Color("#ff8fab"), Color("#ffd166"), Color("#a0c4ff")][seed % 3]
	draw_line(pos, pos + Vector2(0, -10), Color("#4e9a6a"), 2.0)
	for k in range(5):
		var a: float = TAU * float(k) / 5.0
		draw_circle(pos + Vector2(cos(a), sin(a)) * 5.0 + Vector2(0, -12), 3.2, col)
	draw_circle(pos + Vector2(0, -12), 2.2, Color("#fff3b0"))

func _draw_grid() -> void:
	var ink: Color = Color("#4a3525")
	for i in range(9):
		var cell: Dictionary = engine.grid[i]
		var center: Vector2 = to_screen(GameData.grid_center(i))
		var unlocked: bool = bool(cell["unlocked"])
		var size: float = 62.0 if i != 4 else 74.0
		var r := Rect2(center.x - size * 0.5, center.y - size * 0.5, size, size)
		var depth: float = 10.0
		var top_col: Color
		var right_col: Color
		var front_col: Color
		if not unlocked:
			top_col = Color("#ffb3c1")
			right_col = Color("#d66d86")
			front_col = Color("#e88ba2")
		elif i == 4:
			top_col = Color("#ffe9a8")
			right_col = Color("#c99a4a")
			front_col = Color("#e8bb68")
		else:
			top_col = Color("#87d56a")
			right_col = Color("#4e9940")
			front_col = Color("#66b851")
		_draw_shadow(center + Vector2(3, size * 0.5 + 8), size * 0.46, 8.0, Color(0, 0, 0, 0.18))
		draw_style_box(_panel_style(right_col, ink, 10), Rect2(r.position.x + 3, r.position.y + depth, size, size))
		draw_style_box(_panel_style(front_col, ink, 10), Rect2(r.position.x, r.position.y + depth, size, size - depth))
		draw_style_box(_panel_style(top_col, ink, 10), r)
		draw_rect(Rect2(r.position.x + 4, r.position.y + 4, size - 8, (size - 8) * 0.45), Color(1, 1, 1, 0.18))
		if unlocked:
			if i == 4:
				var pulse: float = 0.5 + 0.5 * sin(t * 2.5)
				_draw_ring(center, 48.0 + 3.0 * pulse, Color(1, 0.85, 0.24, 0.45 + 0.25 * pulse), 3.0)
				draw_rect(Rect2(center.x - 15, center.y - size * 0.5 - 3, 5, size * 0.5 + 9), Color("#e8563f"))
				draw_rect(Rect2(center.x + 10, center.y - size * 0.5 - 3, 5, size * 0.5 + 9), Color("#e8563f"))
				draw_rect(Rect2(center.x - 20, center.y - size * 0.5 - 6, 40, 6), Color("#e8563f"))
			elif cell["unit"] == null:
				draw_line(center + Vector2(0, 8), center + Vector2(0, -2), ink, 2.0)
				draw_circle(center + Vector2(-5, -4), 5.0, Color("#4fa34a"))
				draw_circle(center + Vector2(5, -7), 5.0, Color("#78cf5f"))
				_text_center(center + Vector2(0, 13), "+", 14, Color(0.3, 0.2, 0.15, 0.5))
		else:
			draw_line(r.position + Vector2(6, 6), r.end - Vector2(6, 6), Color("#ff6b81"), 5.0)
			draw_line(Vector2(r.end.x - 6, r.position.y + 6), Vector2(r.position.x + 6, r.end.y - 6), Color("#ff6b81"), 5.0)
			draw_style_box(_panel_style(Color("#ffd93d"), ink, 5), Rect2(center.x - 11, center.y - 11, 22, 20))
			draw_arc(center + Vector2(0, -10), 6.0, PI, TAU, 12, ink, 2.0)
			_text_center(center + Vector2(0, size * 0.5 - 2), "%dG" % int(cell.get("cost", 0)), 11, ink)
		if i == selected_cell or i == hover_cell:
			var col: Color = Color("#4ecdc4") if i == selected_cell else Color("#ffffff")
			draw_rect(r.grow(3.0), col, false, 2.5)

func _panel_style(bg: Color, border: Color, radius: int) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = bg
	sb.border_color = border
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(radius)
	sb.shadow_color = Color(0, 0, 0, 0.35)
	sb.shadow_size = 4
	return sb

func _draw_shadow(center: Vector2, rx: float, ry: float, color: Color) -> void:
	var pts := PackedVector2Array()
	for i in range(16):
		var a: float = TAU * float(i) / 16.0
		pts.append(center + Vector2(cos(a) * rx, sin(a) * ry))
	draw_colored_polygon(pts, color)

func _text_center(pos: Vector2, text: String, size: int, color: Color) -> void:
	var w: float = font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	draw_string(font, Vector2(pos.x - w * 0.5, pos.y), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

func _draw_ring(center: Vector2, radius: float, color: Color, width: float) -> void:
	var pts := PackedVector2Array()
	for i in range(33):
		var a: float = TAU * float(i) / 32.0
		pts.append(center + Vector2(cos(a), sin(a)) * radius)
	draw_polyline(pts, color, width, true)

func _centered_crop(tex: Texture2D, dst_size: Vector2) -> Rect2:
	var sw: float = float(tex.get_width())
	var sh: float = float(tex.get_height())
	var ratio: float = dst_size.x / maxf(1.0, dst_size.y)
	var crop_w: float = mini(sw, sh * ratio)
	var crop_h: float = mini(sh, sw / ratio)
	return Rect2((sw - crop_w) * 0.5, (sh - crop_h) * 0.18, crop_w, crop_h)

func _portrait(id: String) -> Texture2D:
	if portrait_cache.has(id):
		return portrait_cache[id]
	var path: String = GameData.portrait_path(id)
	var tex: Texture2D = null
	if not path.is_empty() and ResourceLoader.exists(path):
		tex = load(path) as Texture2D
	portrait_cache[id] = tex
	return tex

func _draw_towers() -> void:
	for i in range(9):
		var u: Variant = engine.grid[i]["unit"]
		if u == null:
			continue
		var center: Vector2 = to_screen(GameData.grid_center(i))
		var cfg: Dictionary = u["cfg"]
		var faction: Color = GameData.color_for_faction(String(cfg.get("faction", "")))
		var rarity: Color = GameData.color_for_rarity(String(cfg.get("rarity", "")))
		var bob: float = sin(t * 2.0 + float(i)) * 2.0
		_draw_shadow(center + Vector2(0, 18), 18.0, 6.0, Color(0, 0, 0, 0.3))
		# 身体 / 披风
		var body: PackedVector2Array = PackedVector2Array([
			center + Vector2(-12, 14 + bob), center + Vector2(12, 14 + bob),
			center + Vector2(8, -8 + bob), center + Vector2(-8, -8 + bob),
		])
		draw_colored_polygon(body, faction.lerp(Color("#202442"), 0.35))
		# 头部
		draw_circle(center + Vector2(0, -14 + bob), 9.5, Color("#ffe0c2"))
		# 头发
		var hair: PackedVector2Array = PackedVector2Array([
			center + Vector2(-11, -16 + bob), center + Vector2(-6, -27 + bob),
			center + Vector2(6, -27 + bob), center + Vector2(11, -16 + bob),
			center + Vector2(7, -20 + bob), center + Vector2(-7, -20 + bob),
		])
		draw_colored_polygon(hair, faction.darkened(0.35))
		_draw_silhouette(center, cfg, faction, bob)
		# 本人立绘小像（强化角色辨识度）
		var tex: Texture2D = _portrait(String(cfg.get("id", "")))
		if tex != null:
			var dst := Rect2(center.x - 11, center.y - 38, 22, 24)
			draw_texture_rect_region(tex, dst, _centered_crop(tex, dst.size), Color(1, 1, 1, 0.95))
			draw_rect(dst, rarity, false, 1.5)
		# 稀有度角标 / 星级
		draw_rect(Rect2(center.x - 28, center.y - 34, 56, 56), rarity, false, 2.0)
		if String(cfg.get("rarity", "")) == "R" or String(cfg.get("rarity", "")) == "SR":
			var stars_text: String = "★".repeat(clampi(int(u["level"]), 1, 3))
			draw_string(font, center + Vector2(-18, -40), stars_text, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color("#f5c842"))
		elif int(u["level"]) > 1:
			draw_string(font, center + Vector2(-16, -40), "Lv.%d" % int(u["level"]), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("#f5c842"))
		if int(u["stacks"]) > 1:
			draw_string(font, center + Vector2(16, -40), "x%d" % int(u["stacks"]), HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("#a7f3d0"))
		# 血/蓝条
		_draw_bar(center + Vector2(-24, 34), 48, 4, 1.0, faction, 0.0)
		_draw_bar(center + Vector2(-24, 40), 48, 3, float(u["mp"]) / 100.0, Color("#69b7ff"), 0.0)

func _draw_silhouette(center: Vector2, cfg: Dictionary, col: Color, bob: float) -> void:
	var id: String = String(cfg.get("id", ""))
	var rarity: String = String(cfg.get("rarity", ""))
	if rarity == "SSR" or id == "ssr_reimu":
		draw_rect(Rect2(center.x - 13, center.y - 32 + bob, 26, 5), Color("#ef476f"))
		draw_rect(Rect2(center.x - 7, center.y - 38 + bob, 14, 7), Color("#ef476f"))
		draw_circle(center + Vector2(0, -42 + bob), 4, Color("#fff3b0"))
	elif id.contains("fairy") or id.contains("youmu") or id.contains("tengu"):
		draw_colored_polygon(PackedVector2Array([
			center + Vector2(-7, -14 + bob), center + Vector2(-24, -26 + bob), center + Vector2(-16, -4 + bob),
		]), Color("#9be7ff", 0.65))
		draw_colored_polygon(PackedVector2Array([
			center + Vector2(7, -14 + bob), center + Vector2(24, -26 + bob), center + Vector2(16, -4 + bob),
		]), Color("#9be7ff", 0.65))
	elif id.contains("oni") or id.contains("devil") or rarity == "SR":
		draw_colored_polygon(PackedVector2Array([
			center + Vector2(-9, -24 + bob), center + Vector2(-14, -36 + bob), center + Vector2(-3, -28 + bob),
		]), col.lightened(0.25))
		draw_colored_polygon(PackedVector2Array([
			center + Vector2(9, -24 + bob), center + Vector2(14, -36 + bob), center + Vector2(3, -28 + bob),
		]), col.lightened(0.25))
	else:
		draw_circle(center + Vector2(11, -2 + bob), 4, col.lightened(0.4))

func _draw_bar(pos: Vector2, width: float, height: float, ratio: float, col: Color, _unused: float) -> void:
	draw_rect(Rect2(pos.x, pos.y, width, height), Color("#0b0d1a"))
	draw_rect(Rect2(pos.x + 1, pos.y + 1, maxf(0.0, (width - 2) * clampf(ratio, 0.0, 1.0)), height - 2), col)

func _draw_enemies() -> void:
	for e in engine.enemies:
		var p: Vector2 = to_screen(e["pos"])
		var size: float = float(e["size"]) * SCALE * 0.52
		var col: Color = e["color"]
		var id: String = String(e["id"])
		var bob: float = sin(t * 5.0 + p.x * 0.05) * 2.0
		_draw_shadow(p + Vector2(0, size * 0.55), size * 0.75, size * 0.25, Color(0, 0, 0, 0.32))
		if e["is_boss"]:
			_draw_ring(p, size + 10.0 + 2.0 * sin(t * 3.0), Color(col.r, col.g, col.b, 0.35), 3.0)
			draw_colored_polygon(PackedVector2Array([
				p + Vector2(-size * 0.7, -size * 0.5), p + Vector2(-size, -size * 1.3), p + Vector2(-size * 0.25, -size * 0.75),
			]), col.darkened(0.2))
			draw_colored_polygon(PackedVector2Array([
				p + Vector2(size * 0.7, -size * 0.5), p + Vector2(size, -size * 1.3), p + Vector2(size * 0.25, -size * 0.75),
			]), col.darkened(0.2))
			draw_rect(Rect2(p.x - size * 0.6, p.y - size * 1.5, size * 1.2, 5), Color("#f5c842"))
		match id:
			"slime_s", "slime_m":
				draw_circle(p + Vector2(0, bob * 0.4), size, col)
				draw_circle(p + Vector2(-size * 0.35, -size * 0.2), size * 0.35, Color(1, 1, 1, 0.35))
				draw_circle(p + Vector2(-size * 0.3, -size * 0.15), 2.2, Color("#1b1b2a"))
				draw_circle(p + Vector2(size * 0.3, -size * 0.15), 2.2, Color("#1b1b2a"))
			"fairy_s", "fairy_fast":
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(-3, -4), p + Vector2(-size * 1.5, -size), p + Vector2(-size * 0.5, size * 0.4),
				]), Color("#a8e6ff", 0.75))
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(3, -4), p + Vector2(size * 1.5, -size), p + Vector2(size * 0.5, size * 0.4),
				]), Color("#a8e6ff", 0.75))
				draw_circle(p + Vector2(0, bob * 0.3), size * 0.65, col)
			"ghost":
				draw_circle(p + Vector2(0, -size * 0.2), size * 0.9, Color(col.r, col.g, col.b, 0.72))
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(-size * 0.9, 0), p + Vector2(size * 0.9, 0), p + Vector2(size * 0.6, size), p + Vector2(0, size * 0.6), p + Vector2(-size * 0.6, size),
				]), Color(col.r, col.g, col.b, 0.55))
				draw_circle(p + Vector2(-size * 0.3, -size * 0.3), 2.5, Color("#2b2b44"))
				draw_circle(p + Vector2(size * 0.3, -size * 0.3), 2.5, Color("#2b2b44"))
			"wolf", "boss_wolf":
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(-size, size * 0.5), p + Vector2(-size * 0.6, -size * 0.5), p + Vector2(size * 0.8, -size * 0.4),
					p + Vector2(size, size * 0.5), p + Vector2(size * 0.2, size * 0.8),
				]), col)
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(size * 0.5, -size * 0.4), p + Vector2(size * 0.7, -size * 1.1), p + Vector2(size * 0.9, -size * 0.4),
				]), col.darkened(0.2))
			"youkai_wall":
				var hex := PackedVector2Array()
				for k in range(6):
					var a: float = TAU * float(k) / 6.0 + 0.5
					hex.append(p + Vector2(cos(a), sin(a)) * size)
				draw_colored_polygon(hex, col)
				draw_polyline(hex, col.lightened(0.3), 2.0, true)
			"yuki_onna":
				for k in range(6):
					var a: float = TAU * float(k) / 6.0 + t * 0.3
					draw_line(p + Vector2(cos(a), sin(a)) * size * 0.3, p + Vector2(cos(a), sin(a)) * size, Color("#e0f7ff", 0.85), 2.5)
				draw_circle(p + Vector2(0, bob * 0.2), size * 0.55, col)
			_:
				draw_circle(p + Vector2(0, bob * 0.3), size, col)
				draw_circle(p + Vector2(-size * 0.3, -size * 0.2), 2.0, Color("#1b1b2a"))
				draw_circle(p + Vector2(size * 0.3, -size * 0.2), 2.0, Color("#1b1b2a"))
		# DOT 状态色环
		var dot_col: Color = Color.BLACK
		if not e["dots"]["burn"].is_empty():
			dot_col = Color("#ff7b54")
		elif not e["dots"]["poison"].is_empty():
			dot_col = Color("#65d6ad")
		elif not e["dots"]["bleed"].is_empty():
			dot_col = Color("#ef476f")
		if dot_col != Color.BLACK:
			_draw_ring(p, size + 4.0, dot_col, 2.0)
		if float(e["stun"]) > 0.0:
			draw_string(font, p + Vector2(-6, -size - 18), "✦", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color("#8be9fd"))
		var bar_w: float = maxf(24.0, size * 2.0)
		var ratio: float = clampf(float(e["hp"]) / maxf(1.0, float(e["max_hp"])), 0.0, 1.0)
		_draw_bar(p + Vector2(-bar_w * 0.5, -size - 14), bar_w, 4, ratio, Color("#4ade80") if ratio > 0.35 else Color("#ef476f"), 0.0)

func _draw_summons() -> void:
	for s in engine.summons:
		var p: Vector2 = to_screen(s["pos"])
		var a: float = clampf(float(s["ttl"]) / 12.0, 0.0, 1.0)
		draw_circle(p, 7.0, Color("#c8b6ff", 0.25 * a))
		draw_circle(p, 3.5, Color("#e0d4ff", 0.9 * a))

func _draw_projectiles() -> void:
	for pr in engine.projectiles:
		var p: Vector2 = to_screen(pr["pos"])
		var col: Color = pr["color"]
		draw_line(p, p - Vector2(pr["dir"]) * 16.0 * SCALE, Color(col.r, col.g, col.b, 0.35), 3.0, true)
		draw_circle(p, 4.0, col)
		draw_circle(p, 7.0, Color(col.r, col.g, col.b, 0.22))

func _draw_vfx() -> void:
	for v in engine.vfx:
		var a: float = clampf(float(v["life"]) / maxf(0.01, float(v["max"])), 0.0, 1.0)
		var p: Vector2 = to_screen(v["pos"])
		var col: Color = v["color"]
		var r: float = float(v["radius"])
		col.a *= a
		match String(v["kind"]):
			"hit":
				draw_circle(p, 3.0 + 4.0 * (1.0 - a), col)
			"burst":
				_draw_ring(p, r * (1.4 - a), col, 3.0)
			"death":
				_draw_ring(p, r * (1.5 - a), col, 3.0)
				for k in range(6):
					var ang: float = TAU * float(k) / 6.0
					draw_line(p + Vector2(cos(ang), sin(ang)) * r * 0.3, p + Vector2(cos(ang), sin(ang)) * r * (1.2 - a), col, 2.0)
			"shot":
				_draw_ring(p, r * (1.2 - a) * 0.5, col, 2.0)
			"chain":
				for k in range(3):
					var ang: float = randf() * TAU
					draw_line(p + Vector2(cos(ang), sin(ang)) * r * 0.2, p + Vector2(cos(ang + 1.2), sin(ang + 1.2)) * r, col, 2.5)
			"ice":
				for k in range(6):
					var ang: float = TAU * float(k) / 6.0
					draw_line(p, p + Vector2(cos(ang), sin(ang)) * r, col, 2.0)
			"ultimate":
				_draw_ring(p, r * (1.3 - a), col, 5.0)
				_draw_ring(p, r * (0.8 - a * 0.4), Color(col.r, col.g, col.b, 0.6), 3.0)
				for k in range(10):
					var ang: float = TAU * float(k) / 10.0 + t
					draw_line(p + Vector2(cos(ang), sin(ang)) * r * 0.4, p + Vector2(cos(ang), sin(ang)) * r * 1.4, col, 2.0)
			"coin":
				draw_circle(p, 7.0 * (1.4 - a), col)
				draw_string(font, p + Vector2(-5, 4), "G", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("#3b2a00"))
			"execute":
				draw_line(p + Vector2(-r, -r), p + Vector2(r, r), col, 3.0)
				draw_line(p + Vector2(r, -r), p + Vector2(-r, r), col, 3.0)
			"field", "timestop":
				draw_rect(RECT, Color(col.r, col.g, col.b, 0.06 * a))
				_draw_ring(Vector2(240, 180) * SCALE + RECT.position, 180.0 * (1.2 - a), col, 4.0)
			"levelup":
				draw_string(font, p + Vector2(-30, -40 * (1.0 - a)), "LEVEL UP", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, col)
			_:
				draw_circle(p, r * (1.0 - a * 0.4), col)

func _draw_overlay() -> void:
	if not engine.wave_active and not engine.ended and engine.wave < GameData.TOTAL_WAVES:
		var msg: String = "第 %d 波  ·  %s 秒后自动开战" % [engine.wave + 1, str(maxi(0, ceili(engine.countdown)))]
		var pos: Vector2 = Vector2(RECT.position.x + RECT.size.x * 0.5 - 155, RECT.position.y + 70)
		draw_style_box(_panel_style(Color(1, 0.97, 0.88, 0.94), Color("#c89100"), 10), Rect2(pos.x - 14, pos.y - 6, 338, 38))
		draw_string(font, pos + Vector2(0, 24), msg, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color("#4a3525"))
	if engine.paused:
		draw_rect(RECT, Color(0, 0, 0, 0.4))
		draw_string(font, RECT.position + Vector2(RECT.size.x * 0.5 - 42, RECT.size.y * 0.5), "已暂停", HORIZONTAL_ALIGNMENT_LEFT, -1, 28, Color.WHITE)
