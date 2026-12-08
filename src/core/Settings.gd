extends Node
## 全局设置：标题页“总设置”加载；语言/分辨率/窗口模式等格式类设置
## 游戏运行类设置（音乐、速度、自动开波）在游戏内“游戏设置”中调整
## 配置保存到 user://settings.cfg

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
const LANGUAGES: Array[String] = ["zh_CN"]
const WINDOW_MODES: Array[String] = ["窗口", "全屏", "最大化"]

var index: int = DEFAULT_INDEX
var language: String = "zh_CN"
var window_mode: int = 0
var music_enabled: bool = true
var music_volume: float = 0.7
var tutorial_seen: bool = false
var low_quality: bool = false # 低画质：关全屏染色/粒子/抖动，保留飘字与状态环

func _ready() -> void:
	load_settings()
	apply()

func resolution() -> Vector2i:
	return OPTIONS[clampi(index, 0, OPTIONS.size() - 1)]

func resolution_text() -> String:
	var r: Vector2i = resolution()
	return "%dx%d" % [r.x, r.y]

func language_text() -> String:
	return "简体中文" if language == "zh_CN" else language

func window_mode_text() -> String:
	return WINDOW_MODES[clampi(window_mode, 0, WINDOW_MODES.size() - 1)]

func load_settings() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(CONFIG_PATH) != OK:
		return
	index = clampi(int(cfg.get_value("display", "resolution_index", DEFAULT_INDEX)), 0, OPTIONS.size() - 1)
	window_mode = clampi(int(cfg.get_value("display", "window_mode", 0)), 0, WINDOW_MODES.size() - 1)
	language = String(cfg.get_value("general", "language", "zh_CN"))
	if not LANGUAGES.has(language):
		language = "zh_CN"
	music_enabled = bool(cfg.get_value("audio", "music_enabled", true))
	music_volume = clampf(float(cfg.get_value("audio", "music_volume", 0.7)), 0.0, 1.0)
	tutorial_seen = bool(cfg.get_value("general", "tutorial_seen", false))
	low_quality = bool(cfg.get_value("graphics", "low_quality", false))

func save_settings() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("display", "resolution_index", index)
	cfg.set_value("display", "window_mode", window_mode)
	cfg.set_value("general", "language", language)
	cfg.set_value("general", "tutorial_seen", tutorial_seen)
	cfg.set_value("audio", "music_enabled", music_enabled)
	cfg.set_value("audio", "music_volume", music_volume)
	cfg.set_value("graphics", "low_quality", low_quality)
	cfg.save(CONFIG_PATH)

func select(new_index: int) -> void:
	if new_index < 0 or new_index >= OPTIONS.size() or new_index == index:
		return
	index = new_index
	save_settings()
	apply()

func set_window_mode(mode: int) -> void:
	window_mode = clampi(mode, 0, WINDOW_MODES.size() - 1)
	save_settings()
	apply_window_mode()
	applied.emit()

func set_music(enabled: bool, volume: float = -1.0) -> void:
	music_enabled = enabled
	if volume >= 0.0:
		music_volume = clampf(volume, 0.0, 1.0)
	save_settings()
	applied.emit()

func set_low_quality(enabled: bool) -> void:
	low_quality = enabled
	save_settings()
	applied.emit()

func mark_tutorial_seen() -> void:
	if not tutorial_seen:
		tutorial_seen = true
		save_settings()

func apply() -> void:
	var window := get_window()
	if window == null:
		return
	var size := Vector2(resolution())
	window.content_scale_size = size
	window.size = size
	apply_window_mode()
	applied.emit()

func apply_window_mode() -> void:
	match window_mode:
		1:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)
		2:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_MAXIMIZED)
		_:
			DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
