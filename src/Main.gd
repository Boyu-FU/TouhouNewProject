extends Node2D
## 入口：装配逻辑引擎、战场绘制层、UI 与 BGM

var engine: GameEngine
var battle: BattleView
var ui: GameUI
var layer: CanvasLayer
var audio: AudioStreamPlayer
var bgm: Dictionary = {}
var audio_ready: bool = false

func _ready() -> void:
	GameData.load_data()
	_build()
	_load_audio()

func _build() -> void:
	if ui != null and is_instance_valid(ui):
		ui.queue_free()
	if layer != null and is_instance_valid(layer):
		layer.queue_free()
	if battle != null and is_instance_valid(battle):
		battle.queue_free()
	if engine != null and is_instance_valid(engine):
		engine.queue_free()
	engine = GameEngine.new()
	engine.name = "GameEngine"
	add_child(engine)
	battle = BattleView.new()
	battle.name = "BattleView"
	add_child(battle)
	battle.setup(engine)
	layer = CanvasLayer.new()
	layer.name = "UILayer"
	add_child(layer)
	ui = GameUI.new()
	ui.name = "GameUI"
	ui.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer.add_child(ui)
	ui.setup(engine, battle)
	if OS.get_cmdline_args().has("--skip-tutorial"):
		ui.skip_tutorial = true
		ui.title_active = false
		ui.modal = ""
	if OS.get_cmdline_args().has("--global-settings"):
		ui.title_active = true
		ui.modal = "global_settings"
	if OS.get_cmdline_args().has("--game-settings"):
		ui.skip_tutorial = true
		ui.title_active = false
		ui.modal = "game_settings"
	engine.start()
	engine.toast.connect(func(msg: String) -> void: ui.show_toast(msg))
	engine.banner.connect(func(msg: String) -> void: ui.show_banner(msg))
	engine.core_replace_requested.connect(func(_cfg: Dictionary) -> void: ui.modal = "replace")
	engine.game_over.connect(func(_win: bool, _wave: int, _stats: Dictionary) -> void: ui.modal = "gameover")
	ui.restart_requested.connect(func() -> void: _build())
	Settings.applied.connect(func() -> void: _apply_audio_settings())

func _load_audio() -> void:
	if audio != null and is_instance_valid(audio):
		audio.queue_free()
	audio = AudioStreamPlayer.new()
	audio.name = "BGM"
	add_child(audio)
	for key in ["menu", "stage1", "stage3boss"]:
		var path: String = "res://assets/audio/%s.opus" % key
		if ResourceLoader.exists(path):
			var stream: AudioStream = load(path) as AudioStream
			if stream != null:
				bgm[key] = stream
	audio_ready = not bgm.is_empty()
	if audio_ready:
		audio.stream = bgm.get("menu")
		_apply_audio_settings()
		audio.play()

func _apply_audio_settings() -> void:
	if audio == null or not is_instance_valid(audio):
		return
	audio.volume_db = -60.0 if not Settings.music_enabled else linear_to_db(maxf(0.01, Settings.music_volume) * 0.25)

func _process(delta: float) -> void:
	engine.tick(delta)
	if audio_ready and audio != null and is_instance_valid(audio):
		_apply_audio_settings()
		var target: AudioStream = bgm.get("menu")
		if engine.wave >= 30 or (engine.wave % 10 == 0 and engine.wave > 0):
			target = bgm.get("stage3boss")
		elif engine.wave >= 1:
			target = bgm.get("stage1")
		if target != null and audio.stream != target and Settings.music_enabled:
			audio.stream = target
			audio.play()

func _unhandled_input(event: InputEvent) -> void:
	if not (event is InputEventKey) or not (event as InputEventKey).pressed:
		return
	match (event as InputEventKey).keycode:
		KEY_SPACE:
			engine.paused = not engine.paused
		KEY_ENTER:
			engine.start_next_wave()
		KEY_ESCAPE:
			if ui != null:
				ui.close_modal()
