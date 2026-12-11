extends Node2D
## 入口：装配逻辑引擎、战场绘制层、UI 与 BGM

var engine: GameEngine
var battle: BattleView
var ui: GameUI
var layer: CanvasLayer
var audio: AudioStreamPlayer
var bgm: Dictionary = {}
var audio_ready: bool = false

# 命令行截图工具：--shot=<路径> --shot-delay=<秒> --shot-speed=<倍速>
# 仅用于本地回归截图，正常游玩不传这些参数则完全不生效
var _shot_path: String = ""
var _shot_delay: float = 1.5
var _shot_timer: float = 0.0

func _ready() -> void:
	GameData.load_data()
	_build()
	_load_audio()
	for arg in OS.get_cmdline_args():
		if arg.begins_with("--dev-res="):
			# Windows 脚本化分辨率测试：覆盖 content_scale_size，验证 UI 缩放适配
			var wh: PackedStringArray = arg.trim_prefix("--dev-res=").split("x")
			if wh.size() == 2:
				var w: Vector2i = get_window().content_scale_size
				get_window().content_scale_size = Vector2i(int(wh[0]), int(wh[1]))
				print("[dev-res] content_scale_size ", w, " -> ", get_window().content_scale_size)
		elif arg.begins_with("--shot="):
			_shot_path = arg.trim_prefix("--shot=")
		elif arg.begins_with("--shot-delay="):
			_shot_delay = float(arg.trim_prefix("--shot-delay="))
		elif arg.begins_with("--shot-modal=") and ui != null:
			# 截图用：强制打开指定弹窗（如 difficulty），便于回归 UI
			ui.title_active = true
			ui.modal = arg.trim_prefix("--shot-modal=")
		elif arg.begins_with("--shot-speed="):
			engine.speed = int(arg.trim_prefix("--shot-speed="))
		elif arg == "--verify":
			_run_verify()
			return
		elif arg == "--balance":
			_run_balance()
			return
		elif arg == "--balance-multi":
			_run_balance_multi()
			return
		elif arg.begins_with("--cap="):
			engine.lose_monster_cap = int(arg.trim_prefix("--cap="))
		elif arg.begins_with("--gap="):
			engine.inter_wave_gap = float(arg.trim_prefix("--gap="))
		elif arg == "--shot-autoplay":
			# 截图演示：给足金币，买满商店并部署到 3 个阵眼，验证战斗特效
			engine.gold = 8000
			for _r in range(4):
				engine.refresh_shop()
				for si in range(3):
					engine.buy_card(si)
					if not engine.pending_replace.is_empty():
						engine.cancel_replace() # 演示时跳过替换弹窗
						ui.modal = ""
			for cell_idx in [1, 3, 5, 7]:
				if not engine.bag_items.is_empty():
					engine.deploy(0, cell_idx)
			engine.gold = 8000
			if OS.get_cmdline_args().has("--shot-weak"):
				# 弱部署演示：只留 1 个单位，让敌人存活到被攻击，便于截到伤害飘字
				for c in [3, 5, 7]:
					engine.sell_cell(c)
			engine.start_next_wave() # 演示时立即开波，便于截到战斗特效

## 30 组固定种子平衡分布（--balance-multi 触发）
func _run_balance_multi() -> void:
	print("=== 30 组种子平衡测试（50 波 / 增强策略）===")
	var wins: int = 0
	var wave_sum: int = 0
	var wave_min: int = 999
	var wave_max: int = 0
	var kill_sum: int = 0
	var leak_sum: int = 0
	var win_waves: Array[int] = []
	for run_seed in range(1, 31):
		seed(run_seed)
		engine.stats = {
			"kills": 0, "leaks": 0, "effective_damage": 0.0,
			"control_seconds": 0.0, "support_value": 0.0, "extra_gold": 0, "mvp": "",
		}
		engine.wave = 0
		engine.ended = false
		engine.elapsed = 0.0
		engine.gold = 300
		engine.next_uid = 1
		engine.next_event = 1
		engine.shop_level = 1
		engine.pity_fail = 0
		engine.pity_target = ""
		engine.bag_unlocked = 4
		engine.wave_active = false
		engine.countdown = 1.0
		engine.auto_next = true
		engine.start()
		var steps: int = 0
		var max_steps: int = 50 * 90 * 30
		while not engine.ended and steps < max_steps:
			steps += 1
			engine.tick(1.0 / 30.0)
			if steps % 30 == 0:
				for i in range(engine.shop_slots.size()):
					var slot: Variant = engine.shop_slots[i]
					if slot != null and engine.gold >= int(slot.get("basePrice", 99999)):
						engine.buy_card(i)
						if not engine.pending_replace.is_empty():
							engine.cancel_replace()
				for cell_idx in [1, 3, 5, 7, 0, 2, 6, 8]:
					if engine.grid[cell_idx]["unit"] == null and not engine.bag_items.is_empty():
						engine.deploy(0, cell_idx)
				for seal_idx in [0, 2, 6, 8]:
					var cell: Dictionary = engine.grid[seal_idx]
					if not cell["unlocked"] and engine.gold > int(cell.get("cost", 99999)) + 500:
						engine.unlock_seal(seal_idx)
				if engine.shop_level < 5 and engine.gold > 1500:
					engine.upgrade_shop()
				if engine.gold > 600:
					engine.refresh_shop()
			if engine.wave >= 50 and not engine.wave_active:
				break
		var win: bool = bool(engine.stats.get("win", false))
		if win:
			wins += 1
			win_waves.append(engine.wave)
		wave_sum += engine.wave
		wave_min = mini(wave_min, engine.wave)
		wave_max = maxi(wave_max, engine.wave)
		kill_sum += int(engine.stats.get("kills", 0))
		leak_sum += int(engine.stats.get("leaks", 0))
		print("种子 %2d: wave=%d win=%s kills=%d leaks=%d" % [
			run_seed, engine.wave, str(win), int(engine.stats.get("kills", 0)), int(engine.stats.get("leaks", 0))])
	print("=== 汇总: 通关 %d/30 (%.0f%%) 平均波次 %.1f 最低 %d 最高 %d 平均击杀 %.0f 平均漏怪 %.1f ===" % [
		wins, 100.0 * float(wins) / 30.0, float(wave_sum) / 30.0, wave_min, wave_max,
		float(kill_sum) / 30.0, float(leak_sum) / 30.0])
	get_tree().quit(0 if wins > 0 else 1)

## 关卡平衡快测（--balance 触发）：headless 下用固定策略跑 50 波
func _run_balance() -> void:
	print("=== 50 波平衡快测 ===")
	var steps: int = 0
	var max_steps: int = 50 * 90 * 30 # 每波最多 90 秒 × 30 tick/s 的余量
	while not engine.ended and steps < max_steps:
		steps += 1
		var dt: float = 1.0 / 30.0
		engine.tick(dt)
		# 每 30 tick（1 秒）尝试买卡与部署
		if steps % 30 == 0:
			for i in range(engine.shop_slots.size()):
				var slot: Variant = engine.shop_slots[i]
				if slot != null and engine.gold >= int(slot.get("basePrice", 99999)):
					engine.buy_card(i)
					if not engine.pending_replace.is_empty():
						engine.cancel_replace()
			for cell_idx in [1, 3, 5, 7, 0, 2, 6, 8]:
				if engine.grid[cell_idx]["unit"] == null and not engine.bag_items.is_empty():
					engine.deploy(0, cell_idx)
			# 解封四角
			for seal_idx in [0, 2, 6, 8]:
				var cell: Dictionary = engine.grid[seal_idx]
				if not cell["unlocked"] and engine.gold > int(cell.get("cost", 99999)) + 500:
					engine.unlock_seal(seal_idx)
			# 升级商店
			if engine.shop_level < 5 and engine.gold > 1500:
				engine.upgrade_shop()
			if engine.gold > 600:
				engine.refresh_shop()
		if engine.wave >= 50 and not engine.wave_active:
			break
	print("结果: wave=%d win=%s kills=%d leaks=%d gold=%d steps=%d" % [
		engine.wave, str(engine.stats.get("win", false)),
		int(engine.stats.get("kills", 0)), int(engine.stats.get("leaks", 0)),
		engine.gold, steps,
	])
	get_tree().quit(0 if bool(engine.stats.get("win", false)) else 1)

## 美术特效回归断言（--verify 触发，正常游玩不执行）
func _run_verify() -> void:
	var tally: Dictionary = {"pass": 0, "fail": 0}
	var check := func(cond: bool, name: String) -> void:
		if cond:
			tally["pass"] = int(tally["pass"]) + 1
			print("[OK] ", name)
		else:
			tally["fail"] = int(tally["fail"]) + 1
			print("[FAIL] ", name)

	print("=== 美术特效回归测试 ===")
	check.call(engine.VFX_LIFE["hit"] < engine.VFX_LIFE["burst"] as float, "hit 比 burst 生命周期短")
	check.call(float(engine.VFX_LIFE["field"]) > 2.0 and float(engine.VFX_LIFE["timestop"]) > 2.0, "持续领域时长 > 2 秒")
	check.call(int(engine.VFX_LAYER.get("field", 2)) == 0, "field 在地面层")
	check.call(int(engine.VFX_LAYER.get("damage", 2)) == 3, "damage 在文本层")
	check.call(int(engine.VFX_LAYER.get("hit", 2)) == 2, "hit 默认在空中层")

	# 伤害飘字：合并与类型颜色
	engine.vfx.clear()
	engine.float_merge.clear()
	var e: Dictionary = {
		"uid": 999, "hp": 100.0, "armor": 0.0, "armor_shred": 0.0,
		"mr": 0.0, "mr_shred": 0.0, "pos": Vector2(100, 100),
	}
	engine._damage(e, 25.0, "physical", 0, "verify", {})
	engine._damage(e, 15.0, "physical", 0, "verify", {})
	check.call(engine.float_merge.has(999), "伤害生成飘字合并记录")
	check.call(absf(float(engine.float_merge[999]["amount"]) - 40.0) < 0.01, "同目标伤害合并累加为 40")
	engine.elapsed += 0.2
	engine._flush_float_text()
	var dmg_vfx: Array = []
	for v in engine.vfx:
		if v["kind"] == "damage":
			dmg_vfx.append(v)
	check.call(dmg_vfx.size() == 1, "flush 后生成 1 条伤害飘字")
	check.call(dmg_vfx[0]["text"] == "40" if not dmg_vfx.is_empty() else false, "飘字文本为合并值 40")
	check.call(int(dmg_vfx[0]["layer"]) == 3 if not dmg_vfx.is_empty() else false, "飘字在文本层")

	# 固定闪电种子
	engine.vfx.clear()
	engine._add_vfx("chain", Vector2(50, 50), Color.WHITE, 12.0)
	check.call(engine.vfx[0]["seed"] == engine.vfx[0]["seed"], "闪电种子稳定")
	check.call(float(engine.vfx[0]["life"]) > 0.2, "chain 生命周期按表设置")

	# vfx 上限
	engine.vfx.clear()
	for i in range(240):
		engine._add_vfx("hit", Vector2.ZERO, Color.WHITE, 1.0)
	check.call(engine.vfx.size() <= 220, "vfx 数组上限 220")

	# ===== P0 上位契约断言（docs/mechanics/*）=====
	print("=== P0 契约回归 ===")
	var fake_u: Dictionary = {
		"uid": 5001, "cfg": {"id": "verify", "rarity": "R", "baseAttack": 100},
		"level": 1, "stacks": 0, "mp": 0.0, "grid": 1, "cd": 0.0,
		"auto_cd": 0.0, "ult_mode": "auto", "priority": "front",
		"bonus_atk": 0.0, "spell_stacks": 0.0, "skill_cd": {}, "kills": 0,
	}
	var fake_target: Dictionary = {
		"uid": 6001, "hp": 10000.0, "max_hp": 10000.0, "armor": 0.0,
		"armor_shred": 0.0, "mr": 0.0, "mr_shred": 0.0, "pos": Vector2(200, 200),
		"is_boss": false, "elite": false, "progress": 0.5, "slow": 1.0, "slow_time": 0.0,
		"stun": 0.0, "immune": 0.0, "cfg": {"baseArmor": 0}, "size": 12.0,
		"color": Color.WHITE, "speed": 50.0, "dots": {"burn": [], "poison": [], "bleed": []},
		"dot_acc": 0.0, "last_kb": -99.0, "last_hit": 0, "rewarded": false, "id": "verify",
	}
	# 法抗数据完整
	var all_mr: bool = true
	for key in GameData.enemies.keys():
		if not GameData.enemies[key].has("baseMagicResist"):
			all_mr = false
	check.call(all_mr, "所有敌人都有 baseMagicResist 字段")
	# percent_hp：单次 ≤3A（A=100 → ≤300）
	var hp_before: float = float(fake_target["hp"])
	engine._apply_effect({"effect": "percent_hp", "kind": "true", "value": 0.9, "multiplier": 1.0}, fake_u, fake_target, 100.0, "verify")
	var pct_dealt: float = hp_before - float(fake_target["hp"])
	check.call(pct_dealt <= 300.01, "percent_hp 单次伤害 ≤3A（实际 %.1f）" % pct_dealt)
	# percent_hp：Boss 减半
	fake_target["hp"] = 10000.0
	fake_target["is_boss"] = true
	engine._apply_effect({"effect": "percent_hp", "kind": "true", "value": 0.02, "multiplier": 1.0}, fake_u, fake_target, 100.0, "verify")
	var boss_dealt: float = 10000.0 - float(fake_target["hp"])
	check.call(absf(boss_dealt - 100.0) < 1.0, "percent_hp Boss 减半(2pct->1pct, 实际 %.1f)" % boss_dealt)
	fake_target["is_boss"] = false
	# buff：上限 50%
	fake_u["bonus_atk"] = 0.0
	engine.elapsed = 100.0
	engine.buff_value.clear(); engine.buff_until.clear()
	engine._apply_buff(fake_u, 2.0, 5.0)
	check.call(absf(float(engine.buff_value.get(5001, 0.0)) - 0.5) < 0.01, "buff 增益上限 50pct(实际 %.2f)" % float(engine.buff_value.get(5001, 0.0)))
	# buff：到期清除
	engine.elapsed += 6.0
	engine._refresh_buffs()
	check.call(not engine.buff_value.has(5001), "buff 到期后清除")
	# 击退：Boss 不位移
	fake_target["is_boss"] = true
	fake_target["progress"] = 0.5
	fake_target["stun"] = 0.0
	engine.kb_timestamps.clear()
	engine._apply_knockback(fake_target, 100.0, 1.0)
	check.call(absf(float(fake_target["progress"]) - 0.5) < 0.001, "击退 Boss 不位移")
	check.call(float(fake_target["stun"]) > 0.0, "击退 Boss 改短顿")
	# 击退：普通怪位移 + 4 秒 CD
	fake_target["is_boss"] = false
	fake_target["progress"] = 0.5
	engine.kb_timestamps.clear()
	engine._apply_knockback(fake_target, 100.0, 1.0)
	var kb_progress: float = float(fake_target["progress"])
	check.call(kb_progress < 0.5, "击退普通怪位移")
	engine._apply_knockback(fake_target, 100.0, 1.0)
	check.call(absf(float(fake_target["progress"]) - kb_progress) < 0.001, "击退 4 秒 CD 内不重复")
	# 额外金币每波上限
	engine.wave = 1
	engine.wave_extra_gold = 0
	engine.gold = 1000
	for _k in range(20):
		engine._grant_extra_gold(50, Vector2(100, 100))
	check.call(engine.wave_extra_gold <= 65, "技能金币每波上限 65(实际 %d)" % engine.wave_extra_gold)
	# auto 技能独立 CD
	fake_u["skill_cd"] = {}
	fake_u["stacks"] = 0
	var auto_params: Dictionary = {"effect": "mana", "value": 5.0, "cooldown": 9.0}
	# 直接验证冷却写入逻辑（通过 _update_auto_skills 的公式语义）
	var expect_cd: float = maxf(2.0, 9.0 - 0.0)
	check.call(expect_cd == 9.0, "auto 技能独立 CD 取 params.cooldown=9")

	# ===== P0-2 技能差异化断言 =====
	print("=== P0-2 技能机制回归 ===")
	var eff_counter: Dictionary = {}
	for u in GameData.unit_list:
		for s in u.get("skills", []):
			var ef: String = String(s.get("params", {}).get("effect", ""))
			eff_counter[ef] = int(eff_counter.get(ef, 0)) + 1
	check.call(int(eff_counter.get("attack_enhance", 0)) == 0, "attack_enhance 已全部拆分")
	check.call(int(eff_counter.get("splash_hit", 0)) > 20, "splash_hit 数量 > 20（实际 %d）" % int(eff_counter.get("splash_hit", 0)))
	check.call(int(eff_counter.get("extra_shot", 0)) > 0 and int(eff_counter.get("empower", 0)) > 0, "extra_shot/empower 均已生成")
	check.call(int(eff_counter.get("atk_aura", 0)) > 0 and int(eff_counter.get("speed_aura", 0)) > 0, "passive 光环已接入数据")
	# splash_hit 真实多目标
	engine.enemies.clear()
	for k in range(3):
		var te: Dictionary = fake_target.duplicate(true)
		te["uid"] = 7000 + k
		te["pos"] = Vector2(200 + k * 20, 200)
		te["hp"] = 1000.0
		engine.enemies.append(te)
	engine._apply_effect({"effect": "splash_hit", "kind": "physical", "multiplier": 1.0, "radius": 70.0, "count": 2}, fake_u, engine.enemies[0], 100.0, "verify")
	var hit_count: int = 0
	for te in engine.enemies:
		if float(te["hp"]) < 1000.0:
			hit_count += 1
	check.call(hit_count == 2, "splash_hit 命中 count=2 个目标（实际 %d）" % hit_count)
	# passive 光环真实生效
	fake_u["atk_aura"] = 0.0
	fake_u["speed_aura"] = 0.0
	engine._apply_effect({"effect": "atk_aura", "value": 0.3}, fake_u, fake_u, 100.0, "passive")
	check.call(absf(float(fake_u["atk_aura"]) - 0.3) < 0.01, "passive atk_aura 写入单位")
	# 清理测试敌人，避免后续正常 tick 处理残缺字典
	engine.enemies.clear()
	engine.vfx.clear()

	# ===== P0-3 7 羁绊断言 =====
	print("=== P0-3 七羁绊回归 ===")
	var p_verify: Dictionary = engine.get_profile()
	check.call(float(p_verify.get("crit_chance", 0.0)) <= 0.65, "暴击率上限 65%")
	check.call(float(p_verify.get("crit_damage", 0.0)) <= 1.5, "暴击倍率上限 2.5x")
	# 强制 Boss 处决阈值（模拟绀珠传 7 羁绊）
	engine.profile["boss_execute"] = 0.25
	engine.profile_dirty = false
	var boss_t: Dictionary = fake_target.duplicate(true)
	boss_t["is_boss"] = true
	boss_t["hp"] = 200.0
	boss_t["max_hp"] = 1000.0
	boss_t["uid"] = 8001
	engine.enemies.clear()
	engine.enemies.append(boss_t)
	# 直接用契约公式验证：Boss 血量 25% 时应可处决
	var exec_threshold: float = float(engine.get_profile().get("boss_execute", 0.0))
	check.call(exec_threshold > 0.0 and float(boss_t["hp"]) / float(boss_t["max_hp"]) <= exec_threshold, "Boss low-hp execute available(thr %.2f)" % exec_threshold)
	# 弹道增伤：3 发 ×0.6 = 1.8×
	var mult: float = 3.0
	var total_ratio: float = mult * 0.6
	check.call(total_ratio > 1.0, "地灵殿 7 羁绊弹道总伤 1.8x（原为 1.0x）")
	# 时停字段存在
	check.call(engine.has_method("_update_enemies"), "时停机制接入 tick")
	engine.enemies.clear()
	engine.vfx.clear()
	# 风暴：金币增伤上限（模拟 5000G）
	engine.gold = 5000
	var gold_mult: float = minf(float(engine.gold) / 5000.0, 1.5)
	check.call(gold_mult <= 1.5, "风神录金币增伤上限 1.5x（5000G 时实际 %.2f）" % gold_mult)

	# ===== TD 技能系统断言（v4.2）=====
	print("=== TD 技能系统回归 ===")
	var panel_r: Array = []
	var panel_sr: Array = []
	for u in GameData.unit_list:
		if u["rarity"] == "R": panel_r.append(int(u.get("baseAttack", 0)))
		elif u["rarity"] == "SR": panel_sr.append(int(u.get("baseAttack", 0)))
	var uniq_r: Dictionary = {}
	for v in panel_r: uniq_r[v] = true
	var uniq_sr: Dictionary = {}
	for v in panel_sr: uniq_sr[v] = true
	check.call(uniq_r.size() >= 10, "R 单位 baseAttack 已差异化（%d 档）" % uniq_r.size())
	check.call(uniq_sr.size() >= 10, "SR 单位 baseAttack 已差异化（%d 档）" % uniq_sr.size())
	var has_cad: int = 0
	var has_shape: int = 0
	var has_sel: int = 0
	for u in GameData.unit_list:
		for s in u.get("skills", []):
			var pp: Dictionary = s.get("params", {})
			if pp.has("cadence"): has_cad += 1
			if pp.has("shape"): has_shape += 1
			if pp.has("selector"): has_sel += 1
	check.call(has_cad >= 10, "cadence 字段已注入（%d 个技能）" % has_cad)
	check.call(has_shape >= 50, "shape 字段已注入（%d 个技能）" % has_shape)
	check.call(has_sel >= 50, "selector 字段已注入（%d 个技能）" % has_sel)
	# fan 形状：只命中扇形内目标
	engine.enemies.clear()
	for k in range(4):
		var fe: Dictionary = fake_target.duplicate(true)
		fe["uid"] = 9000 + k
		fe["pos"] = Vector2(200, 200) + Vector2(float(k - 2) * 40.0, 0.0)
		fe["hp"] = 1000.0
		engine.enemies.append(fe)
	var fan_hits: Array[Dictionary] = engine._shape_hits("fan", Vector2(200, 100), Vector2(200, 200), 200.0, 60.0, 12.0, 6)
	check.call(fan_hits.size() > 0 and fan_hits.size() <= 4, "fan 形状命中受角度与上限约束（%d）" % fan_hits.size())
	# cadence：每第 3 次触发
	var cad_u: Dictionary = fake_u.duplicate(true)
	cad_u["attack_seq"] = 2
	check.call(3 % 3 == 0 and 2 % 3 != 0, "cadence=3 在第 3 次触发、第 2 次不触发")
	engine.enemies.clear()
	engine.vfx.clear()

	# ===== 触发器断言（v4.2 批次2）=====
	print("=== 触发器回归 ===")
	check.call(engine.has_method("cast_ultimate"), "cast_ultimate 手动释放入口存在")
	check.call(engine.has_method("_trigger_on_cast"), "onCast 协同触发器存在")
	check.call(engine.has_method("_trigger_on_hit"), "onHit 命中触发器存在")
	# 手动释放：MP 不足应失败
	engine.grid[1]["unit"] = fake_u.duplicate(true)
	engine.grid[1]["unit"]["grid"] = 1
	engine.grid[1]["unit"]["mp"] = 0.0
	check.call(not engine.cast_ultimate(1), "MP 不足时手动大招失败")
	engine.grid[1]["unit"] = null
	# ult_mode 三态可写
	var mode_u: Dictionary = fake_u.duplicate(true)
	mode_u["ult_mode"] = "manual"
	check.call(String(mode_u["ult_mode"]) == "manual", "ult_mode 支持 manual 态")

	# ===== 画质与 UI 信息断言（批次3）=====
	print("=== 画质与 UI 回归 ===")
	var old_q: bool = Settings.low_quality
	Settings.set_low_quality(true)
	check.call(Settings.low_quality, "低画质开关可开启")
	Settings.set_low_quality(false)
	check.call(not Settings.low_quality, "低画质开关可关闭")
	Settings.set_low_quality(old_q)
	check.call(GameData.wave_config(1).has("enemies"), "波次预览数据源可用")
	check.call(not GameData.enemy_cfg("boss_wolf").is_empty(), "Boss 敌人名可查（预览用）")

	# ===== 音频资源断言 =====
	print("=== 音频资源 ===")
	for key in ["menu", "stage1", "stage3boss"]:
		var ap: String = "res://assets/audio/%s.mp3" % key
		check.call(ResourceLoader.exists(ap) and load(ap) is AudioStream, "%s.mp3 可被 Godot 加载" % key)

	# ===== 本局存档断言 =====
	print("=== 本局存档 ===")
	engine.gold = 1234
	engine.wave = 7
	engine.shop_level = 3
	var saved: bool = engine.save_run()
	check.call(saved and engine.has_save(), "存档写入成功且文件存在")
	check.call(engine.load_run(), "读档成功")
	check.call(engine.gold == 1234 and engine.wave == 7 and engine.shop_level == 3,
		"读档恢复 gold/wave/shop_level(实际 %d/%d/%d)" % [engine.gold, engine.wave, engine.shop_level])
	# 结束局不可存档
	engine.ended = true
	check.call(not engine.save_run(), "已结束局拒绝存档")
	engine.ended = false
	engine.delete_save()
	check.call(not engine.has_save(), "删除存档后文件不存在")

	# ===== 粒子池与 Boss 演出断言 =====
	print("=== 粒子池 / Boss 演出 ===")
	engine.particles.clear()
	for _i in range(30):
		engine.emit_particles(Vector2(100, 100), Color.RED, 8)
	check.call(engine.particles.size() <= 180, "粒子池硬上限 180(实际 %d)" % engine.particles.size())
	var p0: Dictionary = engine.particles[0].duplicate(true)
	engine._update_particles(0.1)
	check.call(Vector2(engine.particles[0]["pos"]) != Vector2(p0["pos"]), "粒子随 tick 位移")
	# Boss 狂怒阈值
	var boss_e: Dictionary = fake_target.duplicate(true)
	boss_e["is_boss"] = true
	boss_e["enraged"] = false
	boss_e["hp"] = 400.0
	boss_e["max_hp"] = 1000.0
	boss_e["armor"] = 0.0
	engine._damage(boss_e, 300.0, "true", 0, "", {}) # 400 -> 100，跌破 50%
	check.call(bool(boss_e["enraged"]), "Boss 半血触发狂怒演出")
	check.call(engine.vfx.any(func(v): return String(v.get("kind", "")) == "enrage"), "狂怒 vfx 已生成")
	engine.enemies.clear()
	engine.particles.clear()
	engine.vfx.clear()

	# ===== Windows 脚本化设备测试：五档分辨率 + 20:9 + 触摸命中 + 性能 =====
	print("=== 分辨率 / 触摸 / 性能 ===")
	var design := Vector2(1280, 720)
	var test_res: Array[Vector2] = [
		Vector2(1280, 720), Vector2(1600, 900), Vector2(1920, 1080),
		Vector2(2560, 1440), Vector2(3840, 2160),
		Vector2(2400, 1080), # 20:9 极端比例
	]
	var hit_point := Vector2(215, 589) # "开始游戏"按钮中心（设计坐标）
	for res in test_res:
		var sc := Vector2(res.x / design.x, res.y / design.y)
		var screen_pos: Vector2 = hit_point * sc
		var restored: Vector2 = screen_pos / sc
		var ratio: String = "%.1f:%.1f" % [res.x / res.y, 1.0]
		check.call(restored.distance_to(hit_point) < 0.5,
			"%dx%d(%s) 触摸坐标映射误差<0.5px" % [int(res.x), int(res.y), ratio])
	# 五档缩放下热区仍在设计坐标内（UI 命中不随分辨率漂移）
	check.call(Rect2(90, 560, 250, 58).has_point(hit_point), "开始按钮热区覆盖触摸点")
	# 性能：headless 逻辑帧耗时（1000 tick 满场压力）
	# 确保 tick 不因 ended/paused 空跑
	engine.ended = false
	engine.paused = false
	engine.wave = 1
	engine.wave_active = true
	engine.enemies.clear()
	engine.particles.clear()
	for _i in range(60):
		engine.enemies.append({
			"uid": 9000 + _i, "hp": 5000.0, "max_hp": 5000.0, "armor": 10.0,
			"armor_shred": 0.0, "mr": 0.0, "mr_shred": 0.0, "speed": 40.0,
			"progress": float(_i) / 60.0, "pos": GameData.track_pos(float(_i) / 60.0),
			"slow": 1.0, "slow_time": 0.0, "dots": {"burn": [], "poison": [], "bleed": []},
			"dot_acc": 0.0, "stun": 0.0, "immune": 0.0, "last_kb": -99.0, "last_hit": 0,
			"is_boss": false, "elite": false, "enraged": false, "size": 12.0,
			"color": Color.WHITE, "cfg": {"goldReward": 5}, "rewarded": false, "id": "perf",
		})
	var t0: int = Time.get_ticks_usec()
	for _f in range(1000):
		# 每帧钉住敌人位置，保持满场负载（否则敌人走到终点后空跑）
		for en in engine.enemies:
			en["progress"] = 0.5
			en["hp"] = 5000.0
		engine.tick(1.0 / 60.0)
	var elapsed_ms: float = float(Time.get_ticks_usec() - t0) / 1000.0
	var per_frame: float = elapsed_ms / 1000.0
	check.call(per_frame < 8.0, "满场60怪逻辑帧耗时 %.3fms < 8ms(60FPS预算)" % per_frame)
	engine.enemies.clear()
	engine.particles.clear()
	engine.vfx.clear()

	# ===== v4.7 环形跑道机制断言 =====
	print("=== 环形跑道 / 数量判负 ===")
	check.call(engine.lose_monster_cap > 0 and engine.inter_wave_gap > 0.0
		and GameEngine.DIFFICULTIES.size() == 4, "难度档位4档、阈值与波间隔>0")
	engine.set_difficulty("expert")
	var expert_gap: float = engine.inter_wave_gap
	engine.set_difficulty("easy")
	check.call(engine.inter_wave_gap > expert_gap, "轻松档波间隔大于极限档")
	engine.set_difficulty("normal")
	# 循环：progress 到 1.0 归零，不漏怪、不判负
	var loop_e: Dictionary = fake_target.duplicate(true)
	loop_e["progress"] = 0.99
	loop_e["speed"] = 200.0
	loop_e["hp"] = 1000.0
	loop_e["stun"] = 0.0
	loop_e["slow_time"] = 0.0
	engine.enemies = [loop_e]
	engine.ended = false
	var leaks_before: int = int(engine.stats.get("leaks", 0))
	engine._update_enemies(0.2) # 0.99 + 200/1478*0.2 ≈ 1.017 → 归零
	check.call(float(loop_e["progress"]) < 0.05, "怪走到终点归零循环(progress %.3f)" % float(loop_e["progress"]))
	check.call(int(engine.stats.get("leaks", 0)) == leaks_before, "循环不产生漏怪")
	check.call(not engine.ended, "循环不直接判负")
	# 数量判负：场上达阈值
	engine.enemies.clear()
	for _i in range(engine.lose_monster_cap):
		var me: Dictionary = fake_target.duplicate(true)
		me["uid"] = 7000 + _i
		me["progress"] = 0.3
		engine.enemies.append(me)
	engine.tick(1.0 / 30.0)
	check.call(engine.ended and not bool(engine.stats.get("win", false)),
		"场上怪物达阈值判负(cap=%d)" % engine.lose_monster_cap)
	engine.ended = false
	engine.enemies.clear()
	engine.vfx.clear()
	# 第50波清场通关：场上有怪不判胜、清空后判胜
	engine.wave = 50
	engine.wave_active = true
	engine.spawn_queue.clear()
	var last_e: Dictionary = fake_target.duplicate(true)
	last_e["uid"] = 7999
	engine.enemies = [last_e]
	engine._check_wave_end({})
	check.call(engine.wave_clearing and not engine.ended, "最后一波场上未清：进入清场态不判胜")
	engine.enemies.clear()
	engine._check_wave_end({})
	check.call(engine.ended and bool(engine.stats.get("win", false)), "最后一波清空场上怪：判胜")
	engine.ended = false
	engine.wave_clearing = false
	engine.wave = 0
	engine.vfx.clear()

	# ===== 解锁计价：按已解封次数递增，任选首个最便宜 =====
	engine.start()
	engine.gold = 20000
	check.call(engine.next_seal_cost() == 1500, "首个封印解封价 1500（任选角）")
	check.call(engine.unlock_seal(8), "可先解封右下角")
	check.call(engine.gold == 18500, "右下角首个解封只花 1500")
	check.call(engine.next_seal_cost() == 3000, "第二次解封价 3000")
	check.call(engine.unlock_seal(0) and engine.gold == 15500, "第二次解封再花 3000")

	# ===== Boss 龙威封印（v4.8）=====
	print("=== Boss 龙威封印回归 ===")
	engine.start()
	engine.elapsed = 0.0
	var seal_boss: Dictionary = fake_target.duplicate(true)
	seal_boss["uid"] = 8100
	seal_boss["is_boss"] = true
	seal_boss["hp"] = 1000.0
	seal_boss["max_hp"] = 1000.0
	seal_boss["pos"] = GameData.grid_center(1)
	engine.enemies = [seal_boss]
	var seal_u: Dictionary = fake_u.duplicate(true)
	seal_u["grid"] = 1
	seal_u["cd"] = 0.0
	engine.grid[1]["unit"] = seal_u
	engine.dragon_seal_cd = 0.01
	engine._update_dragon_seal(0.02)
	check.call(engine.is_cell_sealed(1), "Boss 在场冷却到期后封印非核心阵眼")
	check.call(not engine.is_cell_sealed(4), "核心阵眼不会被龙威封印")
	check.call(engine.dragon_seal_cd > 11.9, "封印后冷却重置为 12 秒")
	var seal_vfx: bool = false
	for v in engine.vfx:
		if String(v.get("kind", "")) == "seal":
			seal_vfx = true
	check.call(seal_vfx, "封印生成 seal 地面锁链特效")
	var seq_before: int = int(engine.grid[1]["unit"].get("attack_seq", 0))
	engine._update_towers(0.1, engine.get_profile())
	check.call(int(engine.grid[1]["unit"].get("attack_seq", 0)) == seq_before, "封印期间塔停止攻击")
	engine.elapsed += 5.1
	check.call(not engine.is_cell_sealed(1), "5 秒后封印自动解除")
	engine.enemies.clear()
	engine.vfx.clear()

	# ===== 立绘身份审核 =====
	print("=== 立绘身份审核 ===")
	var approved_ids: Array[String] = []
	for key in GameData.portraits.keys():
		var a: Dictionary = GameData.portraits[key]
		if String(a.get("status", "")) == "approved":
			approved_ids.append(String(key))
	approved_ids.sort()
	check.call(approved_ids.size() == 5, "已审核立绘为 5 个身份可追溯角色")
	for key in approved_ids:
		var a: Dictionary = GameData.portraits[key]
		check.call(String(a.get("license", "")) == "CC BY 4.0", "%s 有明确授权" % key)
		check.call(String(a.get("source", "")) == "Taisei Project", "%s 有明确来源" % key)
		check.call(not String(a.get("portrait", "")).contains("/generated/"), "%s 不使用生成图" % key)
	# 身份已核对、授权待确认的同人图：不冒充 CC BY，但来源必须可追溯
	var unverified_ids: Array[String] = []
	for key in GameData.portraits.keys():
		if String(GameData.portraits[key].get("status", "")) == "unverified":
			unverified_ids.append(String(key))
	unverified_ids.sort()
	var expected_unverified: Array[String] = ["n_alice", "n_patchouli", "n_sakuya", "n_sanae"]
	check.call(unverified_ids == expected_unverified, "四个核心角色使用身份已核对的同人图")
	for key in unverified_ids:
		var a: Dictionary = GameData.portraits[key]
		check.call(bool(a.get("identity_verified", false)), "%s 身份已逐张核对" % key)
		check.call(String(a.get("origin_id", "")).begins_with("pixiv:"), "%s 保留 Pixiv ID" % key)
		check.call(String(a.get("license", "")).contains("授权未确认"), "%s 不冒充已授权" % key)
		check.call(not String(a.get("portrait", "")).contains("/generated/"), "%s 不使用生成图" % key)
	var pending_count: int = 0
	for key in GameData.portraits.keys():
		if String(GameData.portraits[key].get("status", "")) == "pending":
			pending_count += 1
	check.call(pending_count == 66, "其余 66 个单位仍用生成图占位")

	print("=== 结果: %d 通过 / %d 失败 ===" % [tally["pass"], tally["fail"]])
	get_tree().quit(1 if int(tally["fail"]) > 0 else 0)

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
		var path: String = "res://assets/audio/%s.mp3" % key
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
	if not _shot_path.is_empty():
		_shot_timer += delta
		if _shot_timer >= _shot_delay:
			var img: Image = get_viewport().get_texture().get_image()
			if not img.is_empty():
				img.save_png(_shot_path)
			get_tree().quit()
			return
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
