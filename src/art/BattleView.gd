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
	# Boss 降临/狂怒地面抖动：低画质关闭，且只抖战场不抖 UI（UI 是独立 CanvasItem）
	var shake: Vector2 = Vector2.ZERO
	if engine.seismic > 0.0 and not Settings.low_quality:
		var amp: float = engine.seismic * 5.0
		shake = Vector2(sin(t * 47.0) * amp, cos(t * 39.0) * amp * 0.6)
	draw_set_transform(shake, 0.0, _view_scale())
	_draw_background()
	_draw_track()
	_draw_vfx(0) # L0 地面特效：领域/传送门，压在单位下方
	_draw_decorations()
	_draw_grid()
	_draw_enemies()
	_draw_summons()
	_draw_towers()
	_draw_seals() # 龙威封印：灰度 + 锁链覆盖在塔之上，明确"停攻"状态
	_draw_projectiles()
	_draw_vfx(2) # L1/L2 空中特效：命中、爆发、弹道
	_draw_particles() # 粒子池：死亡/命中碎屑，压在文本之下
	_draw_vfx(3) # L3 文本：伤害数字、金币
	_draw_overlay()
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

func _draw_background() -> void:
	# 明亮蓝天（对齐旧网页版 #b9eaff → #7cc9ee）
	var bands: int = 30
	for i in range(bands):
		var c: Color = Color("#b9eaff").lerp(Color("#7cc9ee"), float(i) / float(bands))
		draw_rect(Rect2(RECT.position.x, RECT.position.y + float(i) * RECT.size.y / bands, RECT.size.x, RECT.size.y / bands + 2.0), c)
	# 注：浮岛几乎占满战场矩形，天空/远山/云朵会被完全遮住，故不绘制。
	# 赛道外围的浅蓝缝隙由上方色带提供。
	# 草地浮岛：侧面土层 + 顶面
	var pad: float = 8.0
	var depth: float = 18.0
	var island := Rect2(RECT.position.x + pad, RECT.position.y + pad, RECT.size.x - pad * 2.0, RECT.size.y - pad * 2.0 - depth)
	_draw_shadow(island.position + Vector2(island.size.x * 0.5, island.size.y + depth), island.size.x * 0.48, 12.0, Color(0, 0, 0, 0.18))
	# 侧面土层：深棕底 + 中层土 + 草皮边缘
	draw_style_box(_panel_style(Color("#6b4a2f"), Color("#4a3525"), 22), Rect2(island.position.x, island.position.y + depth, island.size.x, island.size.y))
	draw_style_box(_panel_style(Color("#8a5e3b"), Color("#4a3525"), 22), Rect2(island.position.x, island.position.y + depth - 4, island.size.x, island.size.y - 4))
	# 土层中的碎石斑点
	for i in range(26):
		var rx: float = island.position.x + 18.0 + fmod(float(i) * 97.0, island.size.x - 36.0)
		var ry: float = island.position.y + depth + 6.0 + fmod(float(i) * 41.0, 12.0)
		draw_circle(Vector2(rx, ry), 2.0 + float(i % 3), Color("#5c3d26", 0.35))
	draw_style_box(_panel_style(Color("#9fdf72"), Color("#4a3525"), 22), island)
	# 顶面草地渐变（上浅下深）
	for i in range(6):
		var gy0: float = island.position.y + float(i) * island.size.y / 6.0
		var gc: Color = Color("#a8e878").lerp(Color("#8fd35f"), float(i) / 6.0)
		draw_rect(Rect2(island.position.x + 3, gy0, island.size.x - 6, island.size.y / 6.0 + 1), gc)
	# 顶面草皮描边回到统一卡通描边
	draw_style_box(_panel_style(Color(0, 0, 0, 0), Color("#4a3525"), 22), island)
	var tile: float = 26.0
	var row: int = 0
	var gy: float = island.position.y + 8.0
	while gy < island.end.y - 10.0:
		var gx: float = island.position.x + 8.0 + (float(row % 2) * tile * 0.5)
		while gx < island.end.x - 12.0:
			draw_rect(Rect2(gx, gy, tile * 0.5, tile * 0.5), Color(1, 1, 1, 0.07))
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

func _draw_spawn_gate(c: Vector2) -> void:
	# 山洞底座石台
	_draw_shadow(c + Vector2(0, 20), 34.0, 9.0, Color(0, 0, 0, 0.22))
	draw_style_box(_panel_style(Color("#7d8a94"), Color("#4a3525"), 10), Rect2(c.x - 32, c.y + 6, 64, 14))
	# 拱门两侧石柱（带高光）
	for sx in [-1.0, 1.0]:
		var px: float = c.x + sx * 24.0
		draw_style_box(_panel_style(Color("#8d99a6"), Color("#4a3525"), 6), Rect2(px - 8, c.y - 20, 16, 32))
		draw_rect(Rect2(px - 5, c.y - 18, 3, 26), Color(1, 1, 1, 0.28))
	# 拱顶石
	var arch := PackedVector2Array()
	for i in range(9):
		var ang: float = PI - PI * float(i) / 8.0
		arch.append(c + Vector2(cos(ang) * 24.0, -20.0 + sin(ang) * 20.0))
	draw_polyline(arch, Color("#4a3525"), 15.0, true)
	draw_polyline(arch, Color("#9aa7b3"), 11.0, true)
	# 幽深洞口（径向渐变的多层椭圆）
	for i in range(5):
		var s: float = 1.0 - float(i) * 0.17
		draw_circle(c + Vector2(0, -2), 18.0 * s, Color("#2b1f3a").lerp(Color("#120b20"), float(i) / 5.0))
	# 传送脉动光环
	var pulse: float = 0.5 + 0.5 * sin(t * 2.4)
	_draw_ring(c + Vector2(0, -2), 15.0 + 2.0 * pulse, Color("#c084fc", 0.35 + 0.3 * pulse), 2.5)
	_draw_ring(c + Vector2(0, -2), 9.0 + 1.5 * (1.0 - pulse), Color("#7dd3fc", 0.5 * pulse), 2.0)
	# 洞口悬浮符文点
	for i in range(4):
		var a: float = t * 1.2 + TAU * float(i) / 4.0
		draw_circle(c + Vector2(cos(a) * 13.0, -2.0 + sin(a) * 13.0), 2.2, Color("#fde68a", 0.85))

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
	# 出怪口：卡通岩石山洞传送门（位于赛道顶端中央）
	var entry: Vector2 = to_screen(GameData.track_pos(0.0))
	_draw_spawn_gate(entry)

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
		# 四角铆钉
		for ox in [-1.0, 1.0]:
			for oy in [-1.0, 1.0]:
				draw_circle(center + Vector2(ox * (size * 0.5 - 7), oy * (size * 0.5 - 7)), 2.0, Color(1, 1, 1, 0.5))
		if unlocked:
			if i == 4:
				var pulse: float = 0.5 + 0.5 * sin(t * 2.5)
				# 核心光柱
				var beam := PackedVector2Array([
					center + Vector2(-14, -size * 0.5 - 2), center + Vector2(14, -size * 0.5 - 2),
					center + Vector2(9, -size * 0.5 - 48), center + Vector2(-9, -size * 0.5 - 48),
				])
				draw_colored_polygon(beam, Color(1, 0.9, 0.45, 0.10 + 0.05 * pulse))
				_draw_ring(center, 48.0 + 3.0 * pulse, Color(1, 0.85, 0.24, 0.45 + 0.25 * pulse), 3.0)
				# 旋转符文点
				for k in range(6):
					var a: float = t * 0.9 + TAU * float(k) / 6.0
					draw_circle(center + Vector2(cos(a), sin(a)) * 44.0, 2.6, Color("#fff3b0", 0.85))
				# 鸟居
				draw_rect(Rect2(center.x - 15, center.y - size * 0.5 - 3, 5, size * 0.5 + 9), Color("#e8563f"))
				draw_rect(Rect2(center.x + 10, center.y - size * 0.5 - 3, 5, size * 0.5 + 9), Color("#e8563f"))
				draw_rect(Rect2(center.x - 20, center.y - size * 0.5 - 6, 40, 6), Color("#e8563f"))
				draw_rect(Rect2(center.x - 17, center.y - size * 0.5 + 6, 34, 4), Color("#c2412f"))
				draw_rect(Rect2(center.x - 3, center.y - size * 0.5 - 3, 6, 14), Color("#ffd93d"))
			elif cell["unit"] == null:
				# 松软土堆 + 生长小苗（呼吸动画）
				var sprout: float = 1.0 + 0.10 * sin(t * 2.0 + float(i))
				draw_circle(center + Vector2(0, 7), 12.0, Color("#6b4a2f", 0.5))
				draw_line(center + Vector2(0, 8), center + Vector2(0, -4 * sprout), ink, 2.0)
				draw_circle(center + Vector2(-5, -4 * sprout), 5.0, Color("#4fa34a"))
				draw_circle(center + Vector2(5, -7 * sprout), 5.0, Color("#78cf5f"))
				draw_circle(center + Vector2(0, -9 * sprout), 4.0, Color("#9be86f"))
				_text_center(center + Vector2(0, 14), "+", 14, Color(0.3, 0.2, 0.15, 0.5))
		else:
			# 封印礼盒 + 锁链
			draw_line(r.position + Vector2(6, 6), r.end - Vector2(6, 6), Color("#ff6b81"), 5.0)
			draw_line(Vector2(r.end.x - 6, r.position.y + 6), Vector2(r.position.x + 6, r.end.y - 6), Color("#ff6b81"), 5.0)
			draw_style_box(_panel_style(Color("#ffd93d"), ink, 5), Rect2(center.x - 11, center.y - 11, 22, 20))
			draw_rect(Rect2(center.x - 2, center.y - 11, 4, 20), Color("#c87832", 0.8))
			draw_arc(center + Vector2(0, -10), 6.0, PI, TAU, 12, ink, 2.0)
			draw_circle(center + Vector2(0, -2), 2.2, Color("#fff3b0"))
			# 金额不在格子上显示，点击后由确认框给出（按解封次数递增）
			_text_center(center + Vector2(0, size * 0.5 + 2), "点击解锁", 11, ink)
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
	ArtText.draw_center(self, font, pos.x, pos.y, text, size, color, ArtText.Style.LIGHT)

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

## 场上单位：伪 3D 人形小雕像（脚底锚点，约 96px 高），带骨骼关节与三面明暗
## 场上单位：Godot 风格立体棋子（StyleBox 圆角基座 + 立绘 + 头顶名称）
func _draw_towers() -> void:
	for i in range(9):
		var u: Variant = engine.grid[i]["unit"]
		if u == null:
			continue
		var center: Vector2 = to_screen(GameData.grid_center(i))
		var cfg: Dictionary = u["cfg"]
		var faction: Color = GameData.color_for_faction(String(cfg.get("faction", "")))
		var rarity: Color = GameData.color_for_rarity(String(cfg.get("rarity", "")))
		var lvl: int = clampi(int(u["level"]), 1, 3)
		var phase: float = t * 2.0 + float(i) * 0.8
		var bob: float = sin(phase) * 2.0
		var name_text: String = String(cfg.get("name", ""))
		# 棋子贴着格子下沿摆放（不再悬在正中）
		var bottom_bias: float = 14.0
		# 脚下投影
		_draw_shadow(center + Vector2(2, 22 + bottom_bias), 26.0, 8.0, Color(0, 0, 0, 0.32))
		# 三星金色光环
		if lvl >= 3:
			_draw_ring(center + Vector2(0, 16 + bottom_bias), 27.0 + 2.0 * sin(t * 3.0), Color("#ffd93d", 0.8), 2.5)
		# ---- 立体底座（Godot StyleBoxFlat：圆角 + 阴影 + 内高光）----
		var base_rect := Rect2(center.x - 26, center.y + 6 + bottom_bias + bob, 52, 16)
		draw_style_box(_panel_style(faction.darkened(0.55), Color("#4a3525"), 8), base_rect)
		draw_style_box(_panel_style(faction.darkened(0.25), Color("#4a3525"), 8), Rect2(base_rect.position.x, base_rect.position.y - 3, base_rect.size.x, base_rect.size.y))
		draw_rect(Rect2(base_rect.position.x + 4, base_rect.position.y + 1, base_rect.size.x - 8, 3), Color(1, 1, 1, 0.25))
		# ---- 立绘主体：放大圆角卡片（Godot StyleBoxFlat 圆角 + 描边）----
		var card_w: float = 54.0
		var card_h: float = 62.0
		var card := Rect2(center.x - card_w * 0.5, center.y - card_h + 10 + bottom_bias + bob, card_w, card_h)
		draw_style_box(_panel_style(Color("#ffffff"), Color("#4a3525"), 10), card)
		var tex: Texture2D = _portrait(String(cfg.get("id", "")))
		if tex != null:
			var inner := Rect2(card.position.x + 3, card.position.y + 3, card.size.x - 6, card.size.y - 6)
			draw_texture_rect_region(tex, inner, _centered_crop(tex, inner.size), Color(1, 1, 1, 1))
		else:
			# 缺图兜底：势力色水晶
			draw_circle(center + Vector2(0, -22 + bob), 18.0, faction)
			draw_circle(center + Vector2(-6, -26 + bob), 6.0, Color(1, 1, 1, 0.4))
		# 稀有度外框
		draw_rect(card.grow(2.0), rarity, false, 2.5)
		draw_rect(Rect2(card.position.x + 3, card.position.y + 3, card.size.x - 6, 5), Color(1, 1, 1, 0.35))
		# ---- 头顶名称：深色木牌 + 金色强艺术字（草地上高对比、可远读）----
		var label_y: float = card.position.y - 10.0
		var label_size: int = 16 if name_text.length() <= 4 else 14
		var label_w: float = ArtText.width(font, name_text, label_size)
		var lx: float = center.x - label_w * 0.5
		var plate := Rect2(lx - 7, label_y - label_size - 2, label_w + 14, label_size + 10)
		# 名牌：米白底 + 稀有度色描边 + 深棕艺术字（对比强、不刺眼）
		draw_style_box(_panel_style(Color("#fffdf6", 0.96), rarity, 6), plate)
		draw_style_box(_panel_style(Color("#fff6e0", 0.92), Color("#c9b79a"), 5), plate.grow(-2.0))
		draw_rect(Rect2(plate.position.x + 3, plate.position.y + 2, plate.size.x - 6, 2), Color(1, 1, 1, 0.75))
		ArtText.draw_center(self, font, center.x, label_y, name_text, label_size,
			Color("#2e2016"), ArtText.Style.STRONG, Color("#fff8e8"))
		# 星级 / 层数：金色描边小标
		var tag: String = ""
		if String(cfg.get("rarity", "")) == "R" or String(cfg.get("rarity", "")) == "SR":
			tag = "★".repeat(lvl)
		elif int(u["level"]) > 1:
			tag = "Lv.%d" % int(u["level"])
		if int(u["stacks"]) > 1:
			tag += " x%d" % int(u["stacks"])
		if not tag.is_empty():
			ArtText.draw_center(self, font, center.x, label_y - label_size - 12, tag, 13,
				Color("#ffd93d"), ArtText.Style.MEDIUM)
		# 技能就绪星标
		if float(u["mp"]) >= 99.0:
			draw_circle(card.end + Vector2(-4, -8), 3.6, Color("#69b7ff", 0.95))
			draw_circle(card.end + Vector2(-4, -8), 7.0, Color("#69b7ff", 0.3))
		# 血/蓝条
		_draw_bar(center + Vector2(-26, 25 + bottom_bias), 52, 4, 1.0, faction, 0.0)
		_draw_bar(center + Vector2(-26, 31 + bottom_bias), 52, 3, float(u["mp"]) / 100.0, Color("#69b7ff"), 0.0)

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
				draw_arc(p + Vector2(0, bob * 0.4), size, PI * 1.05, PI * 1.75, 12, col.darkened(0.25), 3.0)
				draw_circle(p + Vector2(-size * 0.35, -size * 0.2), size * 0.35, Color(1, 1, 1, 0.4))
				draw_circle(p + Vector2(-size * 0.3, -size * 0.15), 2.6, Color("#1b1b2a"))
				draw_circle(p + Vector2(size * 0.3, -size * 0.15), 2.6, Color("#1b1b2a"))
				draw_circle(p + Vector2(-size * 0.3 - 0.8, -size * 0.15 - 0.8), 0.9, Color(1, 1, 1, 0.9))
				draw_circle(p + Vector2(size * 0.3 - 0.8, -size * 0.15 - 0.8), 0.9, Color(1, 1, 1, 0.9))
			"fairy_s", "fairy_fast":
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(-3, -4), p + Vector2(-size * 1.5, -size), p + Vector2(-size * 0.5, size * 0.4),
				]), Color("#a8e6ff", 0.75))
				draw_colored_polygon(PackedVector2Array([
					p + Vector2(3, -4), p + Vector2(size * 1.5, -size), p + Vector2(size * 0.5, size * 0.4),
				]), Color("#a8e6ff", 0.75))
				draw_circle(p + Vector2(0, bob * 0.3), size * 0.65, col)
				draw_circle(p + Vector2(-size * 0.2, -size * 0.2 - bob * 0.3), size * 0.22, Color(1, 1, 1, 0.4))
				draw_circle(p + Vector2(-size * 0.18, -size * 0.05), 1.8, Color("#1b1b2a"))
				draw_circle(p + Vector2(size * 0.18, -size * 0.05), 1.8, Color("#1b1b2a"))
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
				draw_circle(p + Vector2(-size * 0.16, -size * 0.18), size * 0.16, Color(1, 1, 1, 0.45))
				draw_circle(p + Vector2(-size * 0.16, -size * 0.05), 1.8, Color("#1b1b2a"))
				draw_circle(p + Vector2(size * 0.16, -size * 0.05), 1.8, Color("#1b1b2a"))
			_:
				draw_circle(p + Vector2(0, bob * 0.3), size, col)
				draw_arc(p + Vector2(0, bob * 0.3), size, PI * 1.05, PI * 1.75, 12, col.darkened(0.22), 2.5)
				draw_circle(p + Vector2(-size * 0.32, -size * 0.28), size * 0.3, Color(1, 1, 1, 0.38))
				draw_circle(p + Vector2(-size * 0.3, -size * 0.15), 2.4, Color("#1b1b2a"))
				draw_circle(p + Vector2(size * 0.3, -size * 0.15), 2.4, Color("#1b1b2a"))
				draw_circle(p + Vector2(-size * 0.3 - 0.8, -size * 0.15 - 0.8), 0.9, Color(1, 1, 1, 0.9))
				draw_circle(p + Vector2(size * 0.3 - 0.8, -size * 0.15 - 0.8), 0.9, Color(1, 1, 1, 0.9))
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
			ArtText.draw(self, font, p + Vector2(-6, -size - 18), "✦", 16, Color("#8be9fd"), ArtText.Style.LIGHT)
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

## 龙威封印：被封阵眼灰度 + 交叉锁链 + 剩余秒数（画在塔之上）
func _draw_seals() -> void:
	if engine == null:
		return
	var ink: Color = Color("#24160e")
	for i in range(9):
		if not engine.is_cell_sealed(i):
			continue
		var center: Vector2 = to_screen(GameData.grid_center(i))
		var size: float = 62.0 if i != 4 else 74.0
		var r := Rect2(center.x - size * 0.5, center.y - size * 0.5, size, size)
		draw_style_box(_panel_style(Color(0.16, 0.12, 0.20, 0.55), ink, 10), r)
		var a: Vector2 = r.position + Vector2(7, 7)
		var b: Vector2 = r.end - Vector2(7, 7)
		_draw_chain(a, b, ink)
		_draw_chain(Vector2(b.x, a.y), Vector2(a.x, b.y), ink)
		var remain: float = maxf(0.0, float(engine.grid[i].get("sealed_until", 0.0)) - engine.elapsed)
		_text_center(center + Vector2(0, size * 0.5 + 4), "封印 %.1fs" % remain, 11, Color("#ffd93d"))

func _draw_chain(a: Vector2, b: Vector2, ink: Color) -> void:
	draw_line(a, b, Color("#3a2b45", 0.95), 7.0)
	draw_line(a, b, Color("#b9a7c9", 0.9), 3.0)
	var steps: int = 5
	for k in range(steps):
		var q: Vector2 = a.lerp(b, float(k) / float(steps))
		draw_circle(q, 3.0, ink)

func _vfx_layer(kind: String) -> int:
	if kind == "field" or kind == "timestop" or kind == "portal" or kind == "seal":
		return 0
	if kind == "damage" or kind == "coin" or kind == "levelup":
		return 3
	return 2

## 粒子池绘制：批量圆点，低画质跳过（引擎已通过 amount 减半）
func _draw_particles() -> void:
	if Settings.low_quality or engine.particles.is_empty():
		return
	for p in engine.particles:
		var life: float = float(p.get("life", 0.0))
		var max_life: float = float(p.get("max", 1.0))
		if life <= 0.0 or max_life <= 0.0:
			continue
		var a: float = clampf(life / max_life, 0.0, 1.0)
		var col: Color = Color(p.get("color", Color.WHITE))
		col.a = a * 0.85
		var sp: Vector2 = to_screen(Vector2(p.get("pos", Vector2.ZERO)))
		draw_circle(sp, float(p.get("size", 2.0)) * (0.5 + a * 0.5), col)

func _draw_vfx(layer: int) -> void:
	var lowq: bool = Settings.low_quality
	for v in engine.vfx:
		var kind: String = String(v.get("kind", ""))
		if _vfx_layer(kind) != layer:
			continue
		# 低画质：跳过纯装饰特效，保留伤害飘字/状态/领域边界
		if lowq and kind in ["hit", "death", "ultimate", "levelup", "fan", "laser", "ring"]:
			continue
		var a: float = clampf(float(v["life"]) / maxf(0.01, float(v["max"])), 0.0, 1.0)
		var p: Vector2 = to_screen(v["pos"])
		var col: Color = v["color"]
		var r: float = float(v["radius"])
		match kind:
			"hit":
				col.a *= a
				draw_circle(p, 2.5 + 5.0 * (1.0 - a), col)
				draw_circle(p, 1.5, Color(1, 1, 1, a))
			"burst":
				col.a *= a
				_draw_ring(p, r * (1.4 - a), col, 3.0)
				_draw_ring(p, r * (0.6 - a * 0.3), Color(1, 1, 1, 0.4 * a), 1.5)
			"fan":
				# 扇形气浪：以 seed 存朝向，画 120 度扇面 + 冲击弧
				col.a *= a
				var base_ang: float = float(v.get("seed", 0.0))
				var spread: float = deg_to_rad(60.0)
				var pts := PackedVector2Array([p])
				for k in range(13):
					var ang: float = base_ang - spread + 2.0 * spread * float(k) / 12.0
					pts.append(p + Vector2(cos(ang), sin(ang)) * r * (1.1 - a * 0.2))
				pts.append(p)
				draw_colored_polygon(pts, Color(col.r, col.g, col.b, 0.25 * a))
				draw_polyline(pts, col, 2.5)
			"laser":
				# 贯穿光束：中心亮线 + 外发光，两端收束
				col.a *= a
				var axis: Vector2 = Vector2(cos(float(v.get("seed", 0.0))), sin(float(v.get("seed", 0.0))))
				var a1: Vector2 = p - axis * r * 0.8
				var b1: Vector2 = p + axis * r * 0.8
				draw_line(a1, b1, Color(col.r, col.g, col.b, 0.25 * a), 10.0)
				draw_line(a1, b1, col, 3.5)
				draw_line(a1, b1, Color(1, 1, 1, 0.75 * a), 1.2)
			"ring":
				# 环形冲击波
				col.a *= a
				_draw_ring(p, r * (1.2 - a * 0.3), col, 5.0)
				_draw_ring(p, r * (0.85 - a * 0.2), Color(1, 1, 1, 0.5 * a), 2.0)
			"death":
				col.a *= a
				_draw_ring(p, r * (1.5 - a), col, 3.0)
				for k in range(6):
					var ang: float = TAU * float(k) / 6.0
					draw_line(p + Vector2(cos(ang), sin(ang)) * r * 0.3, p + Vector2(cos(ang), sin(ang)) * r * (1.2 - a), col, 2.0)
			"shot":
				col.a *= a
				_draw_ring(p, r * (1.2 - a) * 0.5, col, 2.0)
			"chain":
				# 固定折线：seed 在创建时定一次，避免每帧 randf 造成抖动
				col.a *= a
				var seed: float = float(v.get("seed", 0.0))
				var prev: Vector2 = p
				for k in range(1, 5):
					var frac: float = float(k) / 4.0
					var wobble: float = sin(seed + float(k) * 2.7) * r * 0.5
					var q: Vector2 = p + Vector2.UP * (-r + frac * r * 2.0) + Vector2(wobble, 0.0)
					draw_line(prev, q, col, 3.0 - 0.35 * float(k))
					draw_line(prev, q, Color(1, 1, 1, 0.55 * a), 1.0)
					prev = q
			"ice":
				col.a *= a
				for k in range(6):
					var ang: float = TAU * float(k) / 6.0
					var tip: Vector2 = p + Vector2(cos(ang), sin(ang)) * r
					draw_line(p, tip, col, 2.0)
					draw_line(tip, tip + Vector2(cos(ang + 1.2), sin(ang + 1.2)) * r * 0.2, col, 1.5)
				_draw_ring(p, r * 0.6, Color(1, 1, 1, 0.5 * a), 1.5)
			"ultimate":
				col.a *= a
				_draw_ring(p, r * (1.3 - a), col, 5.0)
				_draw_ring(p, r * (0.8 - a * 0.4), Color(1, 1, 1, 0.6 * a), 3.0)
				for k in range(10):
					var ang: float = TAU * float(k) / 10.0 + t
					draw_line(p + Vector2(cos(ang), sin(ang)) * r * 0.4, p + Vector2(cos(ang), sin(ang)) * r * 1.4, col, 2.0)
			"coin":
				col.a *= a
				var rise: Vector2 = p + Vector2.UP * (1.0 - a) * 26.0
				draw_circle(rise, 8.0 * (0.6 + 0.4 * a), col)
				_draw_ring(rise, 8.0 * (0.6 + 0.4 * a), Color("#b8860b", a), 1.5)
				draw_string(font, rise + Vector2(-5, 4), "G", HORIZONTAL_ALIGNMENT_LEFT, -1, 11, Color("#3b2a00"))
			"execute":
				col.a *= a
				draw_line(p + Vector2(-r, -r), p + Vector2(r, r), col, 3.0)
				draw_line(p + Vector2(r, -r), p + Vector2(-r, r), col, 3.0)
			"field":
				# 持续领域：淡入淡出的地面网格 + 旋转符文环
				var fade: float = mini(1.0, (1.0 - a) * 6.0) * a
				if not lowq:
					draw_rect(RECT, Color(col.r, col.g, col.b, 0.045 * fade))
				var center_f: Vector2 = Vector2(240, 180) * SCALE + RECT.position
				_draw_ring(center_f, 180.0 * (0.9 + 0.1 * sin(t * 1.6)), Color(col.r, col.g, col.b, 0.5 * a), 4.0)
				for k in range(8):
					var ang: float = TAU * float(k) / 8.0 + t * 0.6
					var q: Vector2 = center_f + Vector2(cos(ang), sin(ang)) * 150.0
					draw_circle(q, 3.0, Color(col.r, col.g, col.b, 0.6 * a))
			"timestop":
				var fade_t: float = mini(1.0, (1.0 - a) * 6.0) * a
				if not lowq:
					draw_rect(RECT, Color(col.r, col.g, col.b, 0.10 * fade_t))
				var center_t: Vector2 = Vector2(240, 180) * SCALE + RECT.position
				_draw_ring(center_t, 190.0, Color(col.r, col.g, col.b, 0.65 * a), 5.0)
				_draw_ring(center_t, 150.0 * (1.0 + 0.05 * sin(t * 3.0)), Color(1, 1, 1, 0.4 * a), 3.0)
				for k in range(12):
					var ang: float = TAU * float(k) / 12.0 - t * 0.35
					var q: Vector2 = center_t + Vector2(cos(ang), sin(ang)) * 170.0
					draw_line(q, q + Vector2(cos(ang), sin(ang)) * 12.0, Color(col.r, col.g, col.b, 0.7 * a), 2.0)
			"seal":
				# 龙威封印 L0：地面锁链 + 紫色脉冲环（压在塔下方）
				var sa: float = mini(1.0, a * 6.0)
				_draw_ring(p, r * (1.0 + 0.06 * sin(t * 3.0)), Color(col.r, col.g, col.b, 0.8 * sa), 4.0)
				for k in range(6):
					var ang_s: float = TAU * float(k) / 6.0 + t * 0.25
					var s0: Vector2 = p + Vector2(cos(ang_s), sin(ang_s)) * r * 0.45
					var s1: Vector2 = p + Vector2(cos(ang_s), sin(ang_s)) * r * 1.15
					draw_line(s0, s1, Color(col.r, col.g, col.b, 0.85 * sa), 4.0)
					draw_line(s0, s1, Color("#24160e", 0.55 * sa), 1.5)
			"damage":
				# 伤害飘字：上浮 + 强描边艺术字，缩放随生命周期轻微回弹
				var rise_p: Vector2 = p + Vector2.UP * (1.0 - a) * 30.0
				var txt: String = String(v.get("text", ""))
				var size: int = 17 if txt.length() <= 4 else 14
				var scale_pop: float = 1.0 + 0.25 * pow(1.0 - a, 3.0)
				var half: float = ArtText.width(font, txt, size) * 0.5 * scale_pop
				var base: Vector2 = rise_p - Vector2(half, 0.0)
				ArtText.draw(self, font, base, txt, size, col, ArtText.Style.STRONG, Color("#24160e"), a)
			"levelup":
				ArtText.draw(self, font, p + Vector2(-30, -40 * (1.0 - a)), "LEVEL UP", 17, col, ArtText.Style.STRONG)
			"shield":
				col.a *= a
				_draw_hex(p, r, col, 2.0)
			"heal":
				col.a *= a
				var hp: Vector2 = p + Vector2.UP * (1.0 - a) * 20.0
				draw_rect(Rect2(hp.x - 2, hp.y - 7, 4, 14), col)
				draw_rect(Rect2(hp.x - 7, hp.y - 2, 14, 4), col)
			"portal":
				col.a *= a
				_draw_ring(p, r * (1.2 - a * 0.2), col, 3.0)
				draw_circle(p, r * (0.5 - a * 0.3), Color(col.r, col.g, col.b, 0.35 * a))
			"quake":
				# Boss 降临：地裂放射线 + 扩散冲击环
				col.a *= a * 0.85
				var qr: float = r * (1.5 - a * 0.5)
				_draw_ring(p, qr, col, 3.5)
				for k in range(8):
					var qa: float = TAU * float(k) / 8.0 + 0.2
					var q0: Vector2 = p + Vector2(cos(qa), sin(qa)) * qr * 0.35
					var q1: Vector2 = p + Vector2(cos(qa), sin(qa)) * qr
					draw_line(q0, q1, Color(col.r, col.g, col.b, col.a * 0.7), 2.5)
			"enrage":
				# Boss 狂怒：红色双层脉冲环
				var er: float = r * (0.7 + (1.0 - a) * 0.9)
				_draw_ring(p, er, Color(col.r, col.g, col.b, 0.85 * a), 4.0)
				_draw_ring(p, er * 0.62, Color(1, 0.85, 0.6, 0.5 * a), 2.0)
			_:
				col.a *= a
				draw_circle(p, r * (1.0 - a * 0.4), col)

func _draw_hex(center: Vector2, radius: float, col: Color, width: float) -> void:
	var pts := PackedVector2Array()
	for i in range(6):
		var ang: float = TAU * float(i) / 6.0 + PI / 6.0
		pts.append(center + Vector2(cos(ang), sin(ang)) * radius)
	draw_polyline(pts, col, width, true)

func _draw_overlay() -> void:
	if not engine.wave_active and not engine.ended and engine.wave < GameData.TOTAL_WAVES:
		var msg: String = "第 %d 波  ·  %s 秒后自动开战" % [engine.wave + 1, str(maxi(0, ceili(engine.countdown)))]
		var pos: Vector2 = Vector2(RECT.position.x + RECT.size.x * 0.5 - 155, RECT.position.y + 70)
		draw_style_box(_panel_style(Color(1, 0.97, 0.88, 0.94), Color("#c89100"), 10), Rect2(pos.x - 14, pos.y - 6, 338, 55))
		ArtText.draw(self, font, pos + Vector2(0, 16), msg, 20, Color("#3b2a1d"), ArtText.Style.MEDIUM)
		# 下一波敌人预览（docs/ui/godot-ui.md §4 缺口5）
		var ncfg: Dictionary = GameData.wave_config(engine.wave + 1)
		var names: Array[String] = []
		for entry in ncfg.get("enemies", []):
			var ecfg: Dictionary = GameData.enemy_cfg(String(entry.get("configId", "")))
			var nm: String = String(ecfg.get("name", ""))
			if not nm.is_empty() and not names.has(nm):
				names.append(nm)
			if names.size() >= 2:
				break
		var boss_id: String = String(ncfg.get("bossConfigId", ""))
		var preview: String = "来袭：" + " / ".join(names)
		if not boss_id.is_empty():
			var bcfg: Dictionary = GameData.enemy_cfg(boss_id)
			preview += "  ⚠" + String(bcfg.get("name", "BOSS"))
		ArtText.draw(self, font, pos + Vector2(0, 38), preview, 14, Color("#b5456b"), ArtText.Style.MEDIUM)
	if engine.paused:
		draw_rect(RECT, Color(0, 0, 0, 0.4))
		ArtText.draw_center(self, font, RECT.position.x + RECT.size.x * 0.5, RECT.position.y + RECT.size.y * 0.5, "已暂停", 32, Color("#fff0bc"), ArtText.Style.TITLE)
