## Plays every direction of a delivered SpriteFrames and reports what it holds.
## Arguments: the expected JSON, and the PNG to draw every frame into.
extends SceneTree

const FPS := 240.0
const STAGE := Vector2i(192, 192)

var errors: Array[String] = []
var report := {"engine": Engine.get_version_info().string, "errors": errors}


func _initialize() -> void:
	run.call_deferred()


func run() -> void:
	var args := OS.get_cmdline_user_args()
	var expected: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	var hero := (load("res://proof.tscn") as PackedScene).instantiate() as AnimatedSprite2D
	root.add_child(hero)
	var frames := hero.sprite_frames
	if frames == null or frames.resource_path != expected.resource:
		errors.append("The scene lost its SpriteFrames.")
		finish()
		return
	report["animations"] = describe(frames)
	var names := Array(frames.get_animation_names())
	var wanted: Array = expected.animations.keys()
	wanted.sort()
	names.sort()
	if names != wanted:
		errors.append("The animations are %s." % [names])
	var foot: Vector2 = frames.get_meta("gameartcraft_pivot")
	report["pivot"] = [foot.x, foot.y]
	await draw_frames(hero, args[1])
	await play_all(frames, expected.animations)

	# Godot writes the delivered file itself and gives it an identity, as a
	# user's own save in the editor does.
	if expected.resave:
		if ResourceSaver.save(frames, expected.resource) != OK \
				or ResourceSaver.set_uid(expected.resource, ResourceUID.create_id()) != OK:
			errors.append("Godot could not save the resource.")
		var loaded := ResourceLoader.load(
			expected.resource, "SpriteFrames", ResourceLoader.CACHE_MODE_IGNORE_DEEP
		) as SpriteFrames
		report["sameAfterSave"] = loaded != null and describe(loaded) == report.animations
		if not report.sameAfterSave:
			errors.append("Saving and loading changed the animations.")
	finish()


func finish() -> void:
	print(JSON.stringify(report))
	quit(0 if errors.is_empty() else 1)


func describe(frames: SpriteFrames) -> Dictionary:
	var result := {}
	for animation in frames.get_animation_names():
		var cells := []
		for index in frames.get_frame_count(animation):
			var texture := frames.get_frame_texture(animation, index) as AtlasTexture
			var stage := stage_image(texture)
			cells.append({
				"atlas": texture.atlas.resource_path,
				"region": str(texture.region),
				"margin": str(texture.margin),
				"ms": 1000.0 * frames.get_frame_duration(animation, index)
						/ frames.get_animation_speed(animation),
				"pixels": hash_of(stage),
				"visible": not stage.is_invisible(),
			})
		result[str(animation)] = {
			"loop": bool(frames.get_animation_loop(animation)), "frames": cells,
		}
	return result


func hash_of(image: Image) -> String:
	var context := HashingContext.new()
	context.start(HashingContext.HASH_SHA256)
	context.update(image.get_data())
	return context.finish().hex_encode()


## The frame where a centred AnimatedSprite2D in the middle of the stage puts it.
func stage_image(texture: AtlasTexture) -> Image:
	var stage := Image.create_empty(STAGE.x, STAGE.y, false, Image.FORMAT_RGBA8)
	var atlas := texture.atlas.get_image()
	atlas.convert(Image.FORMAT_RGBA8)
	var corner := STAGE / 2 - Vector2i(texture.get_size()) / 2
	stage.blit_rect(atlas, Rect2i(texture.region), corner + Vector2i(texture.margin.position))
	return stage


## One row for each animation, in the order of the directions. The scene's own
## sprite is drawn in a viewport. A headless Godot draws nothing, so there a
## frame is put together from its cell.
func draw_frames(hero: AnimatedSprite2D, path: String) -> void:
	var frames := hero.sprite_frames
	var order := ["_n", "_ne", "_e", "_se", "_s", "_sw", "_w", "_nw"]
	var names := Array(frames.get_animation_names()).map(func(name: StringName) -> String: return str(name))
	names.sort_custom(func(a: String, b: String) -> bool:
		return order.find(a.substr(a.rfind("_"))) < order.find(b.substr(b.rfind("_"))))
	var columns := 0
	for name in names:
		columns = maxi(columns, frames.get_frame_count(name))
	var viewport := SubViewport.new()
	viewport.size = STAGE
	viewport.transparent_bg = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	viewport.canvas_item_default_texture_filter = Viewport.DEFAULT_CANVAS_ITEM_TEXTURE_FILTER_NEAREST
	root.add_child(viewport)
	hero.reparent(viewport)
	hero.position = STAGE / 2
	var draws := DisplayServer.get_name() != "headless"
	var drawn := {}
	var picture := Image.create_empty(columns * STAGE.x, names.size() * STAGE.y, false, Image.FORMAT_RGBA8)
	picture.fill(Color(0.85, 0.88, 0.92))
	for row in names.size():
		var hashes := []
		hero.animation = names[row]
		for index in frames.get_frame_count(names[row]):
			var stage := stage_image(frames.get_frame_texture(names[row], index))
			if draws:
				hero.frame = index
				await RenderingServer.frame_post_draw
				var seen := viewport.get_texture().get_image()
				seen.convert(Image.FORMAT_RGBA8)
				# The import gives transparent pixels the colour of their neighbours.
				seen.premultiply_alpha()
				stage.premultiply_alpha()
				if seen.get_data() != stage.get_data():
					errors.append("%s frame %d is drawn differently." % [names[row], index])
				stage = seen
				hashes.append(hash_of(seen))
			picture.blend_rect(stage, Rect2i(Vector2i.ZERO, STAGE), Vector2i(index, row) * STAGE)
		drawn[names[row]] = hashes
	if draws:
		report["drawn"] = drawn
	if picture.save_png(path) != OK:
		errors.append("Could not save the drawn frames.")


func play_all(frames: SpriteFrames, animations: Dictionary) -> void:
	var events := {}
	var longest := 0.0
	# The first two frames after loading don't have the fixed length.
	for warm_up in 2:
		await process_frame
	for animation: String in animations:
		var expected: Dictionary = animations[animation]
		var sprite := AnimatedSprite2D.new()
		sprite.sprite_frames = frames
		root.add_child(sprite)
		var seen := [[0, Engine.get_process_frames()]]
		events[animation] = seen
		sprite.frame_changed.connect(
			func() -> void: seen.append([sprite.frame, Engine.get_process_frames()]))
		sprite.animation_finished.connect(
			func() -> void: seen.append([-1, Engine.get_process_frames()]))
		sprite.animation = animation
		seen.resize(1)
		sprite.play(animation)
		var total := 0.0
		for ms: float in expected.ms:
			total += ms
		longest = maxf(longest, total)
	await create_timer(longest / 1000.0 + 0.1).timeout
	report["played"] = {}
	for animation: String in animations:
		var expected: Dictionary = animations[animation]
		var seen: Array = events[animation]
		var count: int = expected.ms.size()
		if frames.get_animation_loop(animation) as bool != expected.loop:
			errors.append("%s has the wrong loop setting." % animation)
		if frames.get_frame_count(animation) != count or seen.size() <= count:
			errors.append("%s did not play all of its frames." % animation)
			continue
		var played := []
		for index in count:
			var ms: float = (seen[index + 1][1] - seen[index][1]) * 1000.0 / FPS
			played.append({"frame": seen[index][0], "ms": ms, "expectedMs": expected.ms[index]})
			var next := (index + 1) % count
			if index == count - 1 and not expected.loop:
				next = -1
			if seen[index][0] != index or seen[index + 1][0] != next \
					or absf(ms - expected.ms[index]) > 1010.0 / FPS:
				errors.append("%s differs at frame %d." % [animation, index])
		report.played[animation] = played
