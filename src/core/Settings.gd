extends Node
## 玩家设置：分辨率可在游戏内切换，默认 1920×1080，配置保存到 user://settings.cfg

signal applied

const OPTIONS: Array[Vector2i] = [
	Vector2i(1280, 720),
	Vector2i(1600, 900),
	Vector2i(1920, 1080),
	Vector2i(2560, 1440),
	Vector2i(3840, 2160),
]
const DEFAULT_INDEX: int = 2
const CONFIG_PATH: String = "user://settings.cfg"

var index: int = DEFAULT_INDEX

func _ready() -> void:
	load_settings()
	apply()

func resolution() -> Vector2i:
	return OPTIONS[clampi(index, 0, OPTIONS.size() - 1)]

func resolution_text() -> String:
	var r: Vector2i = resolution()
	return "%dx%d" % [r.x, r.y]

func load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(CONFIG_PATH) == OK:
		index = clampi(int(cfg.get_value("display", "resolution_index", DEFAULT_INDEX)), 0, OPTIONS.size() - 1)

func save_settings() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("display", "resolution_index", index)
	cfg.save(CONFIG_PATH)

func select(new_index: int) -> void:
	if new_index < 0 or new_index >= OPTIONS.size() or new_index == index:
		return
	index = new_index
	save_settings()
	apply()

func apply() -> void:
	var window := get_window()
	if window == null:
		return
	var size := Vector2(resolution())
	window.content_scale_size = size
	window.size = size
	applied.emit()
