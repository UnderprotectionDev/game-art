extends SceneTree

const SCENE := "res://proof.tscn"
const SHEET := "res://gameartcraft/knight_walk.png"
const FPS := 240.0

var result := {
	"engine": Engine.get_version_info().string,
	"importErrors": [],
	"errors": [],
}


func _initialize() -> void:
	run.call_deferred()


func finish() -> void:
	result["ok"] = result.errors.is_empty() and result.importErrors.is_empty()
	print(JSON.stringify(result))
	quit(0 if result.ok else 1)


func run() -> void:
	var args := OS.get_cmdline_user_args()
	var expected: Variant = null
	if args.size() == 1:
		expected = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	if not expected is Dictionary:
		result.errors.append("Pass the expected clip JSON path after --.")
		finish()
		return
	var sheet := Image.load_from_file(ProjectSettings.globalize_path(SHEET))
	var scene := load(SCENE) as PackedScene
	if sheet == null or scene == null:
		result.importErrors.append("The scene or delivered PNG could not be loaded.")
		finish()
		return
	sheet.convert(Image.FORMAT_RGBA8)
	var viewport := SubViewport.new()
	viewport.size = Vector2i(256, 256)
	viewport.transparent_bg = true
	root.add_child(viewport)
	var proof := scene.instantiate()
	viewport.add_child(proof)
	var walker := proof.get_node("Walker") as AnimatedSprite2D
	var frames := walker.sprite_frames
	if frames == null:
		result.importErrors.append("Walker has no SpriteFrames.")
		finish()
		return
	result["resourcePath"] = frames.resource_path
	var size := Vector2i(expected.cellWidth, expected.cellHeight)
	var durations: Array = expected.durationMs
	var animation: StringName = expected.animation
	var names := frames.get_animation_names()
	result["animationNames"] = Array(names)
	if names != PackedStringArray([animation]) or walker.autoplay != animation:
		result.errors.append("Unexpected animation names or scene autoplay.")
	if not frames.has_animation(animation):
		finish()
		return

	var count := frames.get_frame_count(animation)
	result["frameCount"] = count
	result["expectedFrameIds"] = expected.frameIds
	result["hiddenFrameIds"] = expected.hiddenFrameIds
	result["loop"] = frames.get_animation_loop(animation)
	if result.loop != expected.loop:
		result.errors.append("Unexpected loop setting.")
	if count != durations.size() or sheet.get_size() != Vector2i(size.x * count, size.y):
		result.errors.append("Frame count or sheet dimensions differ from the visible cells.")
		finish()
		return
	if count < 2:
		result.errors.append("The playback fixture requires at least two visible frames.")
		finish()
		return

	var order := []
	var frame_ids := []
	var defined_ms := []
	var speed := frames.get_animation_speed(animation)
	for index in count:
		var texture := frames.get_frame_texture(animation, index) as AtlasTexture
		if texture == null or texture.atlas == null or texture.atlas.resource_path != SHEET:
			result.importErrors.append("Frame %d has no delivered atlas texture." % index)
			continue
		var cell := floori(texture.region.position.x / size.x)
		order.append(cell)
		frame_ids.append(expected.frameIds[cell] if cell >= 0 and cell < count else null)
		var ms := 1000.0 * frames.get_frame_duration(animation, index) / speed
		defined_ms.append(ms)
		if cell != index:
			result.errors.append("Playback frame %d uses cell %d." % [index, cell])
		if absf(ms - durations[index]) > 0.001:
			result.errors.append("Frame %d has the wrong SpriteFrames duration." % index)
	result["cellOrder"] = order
	result["frameIdsInPlaybackOrder"] = frame_ids
	result["definedDurationMs"] = defined_ms
	if not result.importErrors.is_empty():
		finish()
		return

	await compare_pixels(viewport, walker, sheet, size, expected)
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	await measure_playback(walker, animation, durations, expected.loop)
	var resaved := "res://.godot/clip-proof-resaved.tres"
	var save_error := ResourceSaver.save(frames, resaved)
	var loaded: SpriteFrames
	if save_error == OK:
		loaded = ResourceLoader.load(resaved, "SpriteFrames", ResourceLoader.CACHE_MODE_IGNORE)
		DirAccess.remove_absolute(resaved)
	result["roundTrip"] = {
		"saveError": save_error,
		"sameMeaning": loaded != null and describe(loaded, animation) == describe(frames, animation),
	}
	if not result.roundTrip.sameMeaning:
		result.errors.append("ResourceSaver round trip changed the animation.")
	finish()


func compare_pixels(
	viewport: SubViewport, walker: AnimatedSprite2D, sheet: Image, size: Vector2i,
	expected: Dictionary,
) -> void:
	walker.stop()
	var current_anchor := Vector2i(expected.pivotX, expected.pivotY) * 2 - size
	var anchor := Vector2i(expected.anchorX, expected.anchorY)
	var before := (anchor - current_anchor).max(Vector2i.ZERO)
	var after := (current_anchor - anchor).max(Vector2i.ZERO)
	var padded := size + before + after
	var scene_position := Vector2i(walker.position)
	var origin := scene_position - padded / 2
	var scene_foot := origin + before + Vector2i(expected.pivotX, expected.pivotY)
	var metadata: Variant = walker.sprite_frames.get_meta("gameartcraft_pivot", null)
	result["renderedFootRows"] = []
	result["pixels"] = []
	if metadata != Vector2(Vector2i(expected.pivotX, expected.pivotY) + before):
		result.errors.append("Unexpected pivot metadata.")
	if not Rect2i(Vector2i.ZERO, viewport.size).encloses(Rect2i(origin, padded)):
		result.errors.append("The full padded cell does not fit the proof viewport.")
		return
	for flip in [Vector2i.ZERO, Vector2i(1, 0), Vector2i(0, 1), Vector2i.ONE]:
		walker.flip_h = flip.x == 1
		walker.flip_v = flip.y == 1
		for index in expected.durationMs.size():
			walker.frame = index
			var want := Image.create_empty(viewport.size.x, viewport.size.y, false, Image.FORMAT_RGBA8)
			var cell := sheet.get_region(Rect2i(Vector2i(index * size.x, 0), size))
			if walker.flip_h:
				cell.flip_x()
			if walker.flip_v:
				cell.flip_y()
			var padding := Vector2i(after.x if flip.x else before.x, after.y if flip.y else before.y)
			want.blit_rect(cell, Rect2i(Vector2i.ZERO, size), origin + padding)
			viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
			await process_frame
			await RenderingServer.frame_post_draw
			var got := viewport.get_texture().get_image()
			got.convert(Image.FORMAT_RGBA8)
			var different := 0
			var bottom := -1
			for y in viewport.size.y:
				for x in viewport.size.x:
					var actual := got.get_pixel(x, y)
					var pixel := want.get_pixel(x, y)
					# The transparent GL framebuffer stores associated RGB.
					var associated := Color(pixel.r * pixel.a, pixel.g * pixel.a, pixel.b * pixel.a, pixel.a)
					if not within_byte(actual, associated):
						different += 1
					if actual.a >= 0.5:
						bottom = y
			result.pixels.append({
				"frame": index, "flip": [flip.x, flip.y], "differentPixels": different,
			})
			if different != 0 or walker.sprite_frames.get_frame_texture(walker.animation, index).get_size() != Vector2(padded):
				result.errors.append("Full cell differs on frame %d, flip %s." % [index, str(flip)])
			if flip == Vector2i.ZERO:
				if index == 0:
					if got.save_png("res://.godot/clip-proof-render.png") != OK:
						result.errors.append("Could not save the rendered frame.")
					var actual_size := Vector2i(walker.sprite_frames.get_frame_texture(walker.animation, index).get_size())
					var actual_foot := scene_position - actual_size / 2
					if metadata is Vector2:
						actual_foot += Vector2i(metadata)
					result["footPosition"] = [actual_foot.x, bottom + 1]
					if actual_foot != scene_foot:
						result.errors.append("The sprite pivot moved in the scene.")
				result.renderedFootRows.append(bottom)
				if bottom != scene_foot.y - 1:
					result.errors.append("Frame %d is off the scene foot line." % index)
	walker.flip_h = false
	walker.flip_v = false


func within_byte(a: Color, b: Color) -> bool:
	const LIMIT := 1.01 / 255.0
	if not is_equal_approx(a.a, b.a):
		return false
	# Godot's default import recolours pixels below this alpha (Fix Alpha Border).
	if b.a < 20.0 / 255.0:
		return true
	if b.a == 1.0:
		return a.is_equal_approx(b)
	return absf(a.r - b.r) <= LIMIT and absf(a.g - b.g) <= LIMIT and absf(a.b - b.b) <= LIMIT


func measure_playback(
	walker: AnimatedSprite2D, animation: StringName, durations: Array, loop: bool,
) -> void:
	walker.stop()
	walker.set_frame_and_progress(0, 0)
	var events := [[0, Engine.get_process_frames()]]
	var changed := func() -> void: events.append([walker.frame, Engine.get_process_frames()])
	var finished := func() -> void: events.append([-1, Engine.get_process_frames()])
	walker.frame_changed.connect(changed)
	walker.animation_finished.connect(finished)
	walker.play(animation)
	var total_ms := 0.0
	for ms in durations:
		total_ms += float(ms)
	await create_timer(total_ms / 1000.0 + 0.10).timeout
	walker.frame_changed.disconnect(changed)
	walker.animation_finished.disconnect(finished)
	walker.stop()
	result["playback"] = []
	for index in durations.size():
		if index + 1 >= events.size():
			result.errors.append("Playback did not advance through the full clip.")
			break
		var seconds: float = (events[index + 1][1] - events[index][1]) / FPS
		result.playback.append({
			"frame": events[index][0], "seconds": seconds, "expectedMs": durations[index],
		})
		var next := (index + 1) % durations.size()
		if index == durations.size() - 1 and not loop:
			next = -1
		if events[index][0] != index or events[index + 1][0] != next \
				or absf(seconds - durations[index] / 1000.0) > 1.01 / FPS:
			result.errors.append("Playback order or measured time differs at frame %d." % index)


func describe(frames: SpriteFrames, animation: StringName) -> Array:
	var values := [
		frames.get_animation_names(), frames.get_animation_loop(animation),
		frames.get_animation_speed(animation), frames.get_meta("gameartcraft_pivot", null),
	]
	for index in frames.get_frame_count(animation):
		var texture := frames.get_frame_texture(animation, index) as AtlasTexture
		values.append([
			frames.get_frame_duration(animation, index), texture.atlas.resource_path,
			texture.region, texture.margin, texture.filter_clip,
		])
	return values
