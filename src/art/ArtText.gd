class_name ArtText
extends RefCounted
## 统一艺术字渲染：多层描边 + 投影 + 主填充 + 顶部高光。
## UI 与战场共用，保证风格一致、浅色/深色底上都可读。

const EDGE := Color("#2a1b12")
const SHADOW := Color(0, 0, 0, 0.42)
const HILITE := Color(1, 1, 1, 0.30)

enum Style {
	PLAIN,   ## 单层，正文小字
	LIGHT,   ## 投影 + 4 向细描边
	MEDIUM,  ## 投影 + 8 向描边（卡片栏位）
	STRONG,  ## 双层投影 + 8 向粗描边 + 顶部高光（人物名称）
	TITLE,   ## 三层投影 + 粗描边 + 双色高光（大标题）
}

## 绘制艺术字。alpha 用于淡入淡出而不破坏描边配色。
static func draw(ci: CanvasItem, font: Font, pos: Vector2, text: String, size: int,
		fill: Color, style: int = Style.MEDIUM, edge: Color = EDGE, alpha: float = 1.0) -> void:
	if text.is_empty():
		return
	var f: Color = fill
	f.a *= alpha
	if style == Style.PLAIN:
		ci.draw_string(font, pos, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, f)
		return
	var e: Color = edge
	e.a *= alpha
	var sh: Color = SHADOW
	sh.a *= alpha
	var al: Color = HILITE
	al.a *= alpha
	# 投影（标题多层）——中文笔画密，投影偏移收敛，避免糊成一团
	if style == Style.TITLE:
		ci.draw_string(font, pos + Vector2(3.5, 4), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, Color(sh.r, sh.g, sh.b, sh.a * 0.45))
		ci.draw_string(font, pos + Vector2(2.0, 2.5), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, sh)
	else:
		var off: float = 2.0 if style == Style.STRONG else 1.4
		ci.draw_string(font, pos + Vector2(off, off), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, sh)
	if style == Style.MEDIUM or style == Style.LIGHT:
		ci.draw_string(font, pos + Vector2(0.8, 0.8), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, sh)
	# 描边：中文用小半径，只保留 4 个正方向 + 4 个斜角，避免填满笔画间隙
	if style == Style.LIGHT:
		for d in [Vector2(-1, 0), Vector2(1, 0), Vector2(0, -1), Vector2(0, 1)]:
			ci.draw_string(font, pos + d, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, e)
	else:
		var w: float = 1.05 if style == Style.TITLE else (0.85 if style == Style.STRONG else 0.7)
		for dx in [-w, 0.0, w]:
			for dy in [-w, 0.0, w]:
				if dx == 0.0 and dy == 0.0:
					continue
				ci.draw_string(font, pos + Vector2(dx, dy), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, e)
	# 主填充
	ci.draw_string(font, pos, text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, f)
	# 顶部高光：仅大字用，错位 0.8px 制造金属立体感
	if style == Style.TITLE:
		ci.draw_string(font, pos + Vector2(0, -1.0), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, al)

## 居中绘制艺术字
static func draw_center(ci: CanvasItem, font: Font, center_x: float, y: float, text: String,
		size: int, fill: Color, style: int = Style.MEDIUM, edge: Color = EDGE, alpha: float = 1.0) -> void:
	var w: float = width(font, text, size)
	draw(ci, font, Vector2(center_x - w * 0.5, y), text, size, fill, style, edge, alpha)

## 文本宽度
static func width(font: Font, text: String, size: int) -> float:
	return font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
