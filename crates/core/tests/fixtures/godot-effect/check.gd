extends SceneTree

## Plays a delivered effect over each ground and compares what Godot draws with
## the sheet's own RGBA.

const FPS := 240.0

var result := {"engine": Engine.get_version_info().string, "errors": [], "pixels": []}


func _initialize() -> void:
	run.call_deferred()


func finish() -> void:
	result["ok"] = result.errors.is_empty()
	print(JSON.stringify(result))
	quit(0 if result.ok else 1)


func run() -> void:
	var expected: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://expected.json"))
	var frames := load(expected.animation) as SpriteFrames
	var sheet := Image.load_from_file(ProjectSettings.globalize_path(expected.picture))
	if frames == null or sheet == null:
		result.errors.append("The delivered files could not be loaded.")
		finish()
		return
	sheet.convert(Image.FORMAT_RGBA8)
	var clip := frames.get_animation_names()[0]
	var count := frames.get_frame_count(clip)
	var size := sheet.get_height()
	if count != int(expected.frames) or sheet.get_width() != size * count:
		result.errors.append("The frame count is wrong.")
	if not frames.get_animation_loop(clip):
		result.errors.append("The effect does not loop.")

	var viewport := SubViewport.new()
	viewport.size = Vector2i(size, size)
	root.add_child(viewport)
	var ground := Sprite2D.new()
	ground.centered = false
	viewport.add_child(ground)
	var effect := AnimatedSprite2D.new()
	effect.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	effect.centered = false
	effect.sprite_frames = frames
	effect.animation = clip
	viewport.add_child(effect)
	for path: String in expected.grounds:
		var scene := Image.load_from_file(ProjectSettings.globalize_path(path))
		scene.convert(Image.FORMAT_RGBA8)
		scene = scene.get_region(Rect2i((scene.get_width() - size) / 2, 0, size, size))
		ground.texture = ImageTexture.create_from_image(scene)
		for index in count:
			effect.frame = index
			viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
			await process_frame
			await RenderingServer.frame_post_draw
			var drawn := viewport.get_texture().get_image()
			drawn.convert(Image.FORMAT_RGBA8)
			compare(path, index, drawn, sheet.get_region(Rect2i(index * size, 0, size, size)), scene)
			if index == 4:
				drawn.save_png("res://.godot/%s-proof.png" % path.get_file().get_basename())
	await measure(effect, clip, count, expected.durationMs)
	finish()


func compare(ground: String, index: int, drawn: Image, cell: Image, scene: Image) -> void:
	var soft := 0
	var furthest := 0.0
	var different := 0
	for y in cell.get_height():
		for x in cell.get_width():
			var pixel := cell.get_pixel(x, y)
			var behind := scene.get_pixel(x, y)
			var got := drawn.get_pixel(x, y)
			if pixel.a > 0.0 and pixel.a < 1.0:
				soft += 1
			var away := 0.0
			for at in 3:
				away = maxf(away, absf(got[at] - lerpf(behind[at], pixel[at], pixel.a)))
			furthest = maxf(furthest, away)
			# Two roundings. Godot's default import also recolours pixels below
			# an alpha of 20 (Fix Alpha Border), which can move them by it.
			var limit := 2.01 if pixel.a >= 20.0 / 255.0 else 20.0
			if away > limit / 255.0:
				different += 1
	result.pixels.append({
		"ground": ground, "frame": index, "softPixels": soft,
		"furthest": roundi(furthest * 255.0), "differentPixels": different,
	})
	if different > 0:
		result.errors.append("Frame %d differs over %s." % [index, ground])


func measure(effect: AnimatedSprite2D, clip: StringName, count: int, duration: float) -> void:
	effect.get_viewport().render_target_update_mode = SubViewport.UPDATE_ALWAYS
	effect.stop()
	effect.set_frame_and_progress(0, 0)
	var starts := [Engine.get_process_frames()]
	effect.frame_changed.connect(func() -> void: starts.append(Engine.get_process_frames()))
	effect.play(clip)
	await create_timer(count * duration / 1000.0 + 0.1).timeout
	var played := []
	for index in mini(count, starts.size() - 1):
		played.append((starts[index + 1] - starts[index]) * 1000.0 / FPS)
	result["playedMs"] = played
	if played.size() != count or played.any(func(ms: float) -> bool: return absf(ms - duration) > 1010.0 / FPS):
		result.errors.append("The frames are not shown for their duration.")
