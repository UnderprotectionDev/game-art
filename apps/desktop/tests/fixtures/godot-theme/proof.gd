extends SceneTree

const SCENE := "res://theme_proof.tscn"
const PNG := "res://.godot/theme-proof-render.png"
const SIDES := ["left", "top", "right", "bottom"]
const FRAME_SIZE := Vector2i(264, 110)


func _initialize() -> void:
	run.call_deferred()


func run() -> void:
	var args := OS.get_cmdline_user_args()
	var kit: Dictionary = JSON.parse_string(args[1])
	if args[0] == "build":
		build(kit)
		return
	await read_scene(kit)


func build(kit: Dictionary) -> void:
	var proof := Control.new()
	proof.name = "ThemeProof"
	proof.theme = load(kit.theme) as Theme
	proof.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	if proof.theme == null:
		proof.free()
		fail("Could not load the delivered Theme.")
		return

	add_panel(proof, "Narrow", "Eşyalar", Vector2(8, 8), Vector2(64, 60))
	add_panel(proof, "Wide", "Görev eşyaları", Vector2(88, 8), Vector2(160, 60))
	add_button(proof, "Enabled", kit.ready, Vector2(8, 78), false)
	add_button(proof, "Disabled", kit.unavailable, Vector2(88, 78), true)

	var waiting := TextureRect.new()
	waiting.name = "Waiting"
	waiting.texture = load(kit.waiting) as Texture2D
	waiting.position = Vector2(168, 78)
	attach(proof, proof, waiting)

	var packed := PackedScene.new()
	var status := packed.pack(proof)
	proof.free()
	if status != OK or ResourceSaver.save(packed, SCENE) != OK:
		fail("Could not save the proof scene.")
		return
	quit()


func add_panel(
	proof: Control, name: String, title: String, at: Vector2, dimensions: Vector2,
) -> void:
	var panel := PanelContainer.new()
	panel.name = name
	panel.position = at
	panel.size = dimensions
	attach(proof, proof, panel)
	var label := Label.new()
	label.name = "Title"
	label.text = title
	label.clip_text = true
	label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	label.add_theme_font_size_override("font_size", 12)
	attach(proof, panel, label)


func add_button(proof: Control, name: String, path: String, at: Vector2, disabled: bool) -> void:
	var button := Button.new()
	button.name = name
	button.position = at
	button.size = (load(path) as Texture2D).get_size()
	button.focus_mode = Control.FOCUS_NONE
	button.disabled = disabled
	attach(proof, proof, button)


func attach(proof: Control, parent: Control, child: Control) -> void:
	parent.add_child(child)
	child.owner = proof


func read_scene(kit: Dictionary) -> void:
	if not root.get_flag(Window.FLAG_NO_FOCUS):
		fail("The Theme proof requires a non-focusing render window.")
		return
	var scene := load(SCENE) as PackedScene
	var viewport := SubViewport.new()
	viewport.size = FRAME_SIZE
	viewport.transparent_bg = true
	root.add_child(viewport)
	var proof := scene.instantiate() as Control
	viewport.add_child(proof)
	await process_frame
	move_mouse(viewport, Vector2(1, 1))
	var frame := await capture(viewport)
	if frame.save_png(PNG) != OK:
		fail("Could not save the rendered Theme.")
		return

	var enabled := proof.get_node("Enabled") as Button
	var disabled := proof.get_node("Disabled") as Button
	var waiting := proof.get_node("Waiting") as TextureRect
	var waiting_pixels := frame.get_region(rect_of(waiting))
	var buttons := {
		"normal": describe_button(enabled, "normal", kit.ready, frame),
		"disabled": describe_button(disabled, "disabled", kit.unavailable, frame),
	}

	var pointer := enabled.get_global_rect().get_center()
	move_mouse(viewport, pointer)
	var hover := await capture(viewport)
	buttons["hover"] = describe_button(enabled, "hover", kit.ready, hover)

	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.position = pointer
	press.pressed = true
	press.button_mask = MOUSE_BUTTON_MASK_LEFT
	viewport.push_input(press, true)
	var pressed := await capture(viewport)
	buttons["pressed"] = describe_button(enabled, "pressed", kit.ready, pressed)

	print(JSON.stringify({
		"engine": Engine.get_version_info().string,
		"theme": proof.theme.resource_path,
		"panels": {
			"narrow": describe_panel(proof.get_node("Narrow"), kit, frame),
			"wide": describe_panel(proof.get_node("Wide"), kit, frame),
		},
		"buttons": buttons,
		"waiting": {
			"texture": waiting.texture.resource_path,
			"visiblePixels": visible_hash(waiting_pixels),
			"pixelsMatch": matches_picture(waiting_pixels, source_image(kit.waiting)),
		},
		"png": ProjectSettings.globalize_path(PNG),
	}))
	quit()


func capture(viewport: SubViewport) -> Image:
	viewport.render_target_update_mode = SubViewport.UPDATE_ONCE
	await process_frame
	await RenderingServer.frame_post_draw
	var frame := viewport.get_texture().get_image()
	frame.convert(Image.FORMAT_RGBA8)
	return frame


func move_mouse(viewport: SubViewport, at: Vector2) -> void:
	var motion := InputEventMouseMotion.new()
	motion.position = at
	viewport.push_input(motion, true)


func describe_button(button: Button, slot: String, path: String, frame: Image) -> Dictionary:
	var style := button.get_theme_stylebox(slot) as StyleBoxTexture
	return {
		"texture": texture_path(style),
		"drawMode": button.get_draw_mode(),
		"pixelsMatch": matches_picture(frame.get_region(rect_of(button)), source_image(path)),
	}


func describe_panel(panel: PanelContainer, kit: Dictionary, frame: Image) -> Dictionary:
	var style := panel.get_theme_stylebox("panel") as StyleBoxTexture
	var label := panel.get_node("Title") as Label
	var source := source_image(kit.panel)
	var drawn := frame.get_region(rect_of(panel))
	var margins: Dictionary = kit.panelMargins
	var actual_margins := {}
	if style != null:
		for side in SIDES.size():
			actual_margins[SIDES[side]] = style.get_texture_margin(side)

	var content := Rect2(Vector2.ZERO, panel.size)
	var resolved := panel.get_theme_stylebox("panel")
	for side in SIDES.size():
		content = content.grow_side(side, -resolved.get_margin(side))
	var font := label.get_theme_font("font")
	var font_size := label.get_theme_font_size("font_size")
	var title_width := font.get_string_size(label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, font_size).x
	return {
		"size": [int(panel.size.x), int(panel.size.y)],
		"texture": texture_path(style),
		"margins": actual_margins if style != null else null,
		"stretch": {
			"horizontal": style.axis_stretch_horizontal, "vertical": style.axis_stretch_vertical,
		} if style != null else null,
		"drawCenter": style.draw_center if style != null else null,
		"corners": {
			"topLeft": corner_matches(drawn, source, Vector2i(margins.left, margins.top), false, false),
			"topRight": corner_matches(drawn, source, Vector2i(margins.right, margins.top), true, false),
			"bottomLeft": corner_matches(drawn, source, Vector2i(margins.left, margins.bottom), false, true),
			"bottomRight": corner_matches(drawn, source, Vector2i(margins.right, margins.bottom), true, true),
		},
		"edges": {
			"left": edge_matches(drawn, source, SIDE_LEFT, margins),
			"top": edge_matches(drawn, source, SIDE_TOP, margins),
			"right": edge_matches(drawn, source, SIDE_RIGHT, margins),
			"bottom": edge_matches(drawn, source, SIDE_BOTTOM, margins),
		},
		"label": {
			"text": label.text,
			"fits": content.encloses(label.get_rect()) and title_width <= label.size.x
				and font.get_height(font_size) <= label.size.y,
		},
	}


func texture_path(style: StyleBoxTexture) -> Variant:
	return style.texture.resource_path if style != null and style.texture != null else null


func rect_of(control: Control) -> Rect2i:
	return Rect2i(control.get_global_rect())


func source_image(path: String) -> Image:
	var source := Image.load_from_file(ProjectSettings.globalize_path(path))
	source.convert(Image.FORMAT_RGBA8)
	return source


func corner_matches(drawn: Image, source: Image, size: Vector2i, right: bool, bottom: bool) -> bool:
	if size.x == 0 or size.y == 0:
		return true
	if size.x > mini(source.get_width(), drawn.get_width()) \
			or size.y > mini(source.get_height(), drawn.get_height()):
		return false
	var from := corner_rect(source, size, right, bottom)
	var to := corner_rect(drawn, size, right, bottom)
	return matches_picture(drawn.get_region(to), source.get_region(from))


func corner_rect(image: Image, size: Vector2i, right: bool, bottom: bool) -> Rect2i:
	return Rect2i(
		Vector2i(image.get_width() - size.x if right else 0, image.get_height() - size.y if bottom else 0),
		size,
	)


# Stretch and both tiling modes resample only along the edge. Every rendered
# cross-section must match a source cross-section across the full thickness.
func edge_matches(drawn: Image, source: Image, side: int, margins: Dictionary) -> bool:
	var along_x := side == SIDE_TOP or side == SIDE_BOTTOM
	var start: int = margins.left if along_x else margins.top
	var end: int = margins.right if along_x else margins.bottom
	var thickness: int = margins[SIDES[side]]
	if thickness == 0:
		return true
	var source_size := source.get_size()
	var drawn_size := drawn.get_size()
	var source_end := (source_size.x if along_x else source_size.y) - end
	var drawn_end := (drawn_size.x if along_x else drawn_size.y) - end
	var source_offset := edge_offset(source_size, side, thickness)
	var drawn_offset := edge_offset(drawn_size, side, thickness)
	var stride := Vector2i(1, thickness) if along_x else Vector2i(thickness, 1)
	var strips: Array[Image] = []
	for index in range(start, source_end):
		var at := Vector2i(index, source_offset) if along_x else Vector2i(source_offset, index)
		strips.append(source.get_region(Rect2i(at, stride)))
	for index in range(start, drawn_end):
		var at := Vector2i(index, drawn_offset) if along_x else Vector2i(drawn_offset, index)
		var actual := drawn.get_region(Rect2i(at, stride))
		if not strips.any(func(strip: Image) -> bool: return matches_picture(actual, strip)):
			return false
	return drawn_end > start


func edge_offset(size: Vector2i, side: int, thickness: int) -> int:
	match side:
		SIDE_RIGHT:
			return size.x - thickness
		SIDE_BOTTOM:
			return size.y - thickness
		_:
			return 0


func matches_picture(drawn: Image, source: Image) -> bool:
	if drawn.get_size() != source.get_size():
		return false
	const BYTE := 1.01 / 255.0
	for y in source.get_height():
		for x in source.get_width():
			var actual := drawn.get_pixel(x, y)
			var expected := source.get_pixel(x, y)
			if not is_equal_approx(actual.a, expected.a):
				return false
			if expected.a == 0.0:
				continue
			if expected.a == 1.0:
				if not actual.is_equal_approx(expected):
					return false
				continue
			# The GL framebuffer stores associated RGB on a transparent viewport.
			if absf(actual.r - expected.r * expected.a) > BYTE \
					or absf(actual.g - expected.g * expected.a) > BYTE \
					or absf(actual.b - expected.b * expected.a) > BYTE:
				return false
	return true


func visible_hash(image: Image) -> String:
	var bytes := image.get_data()
	for index in range(0, bytes.size(), 4):
		if bytes[index + 3] == 0:
			bytes[index] = 0
			bytes[index + 1] = 0
			bytes[index + 2] = 0
	var hash := HashingContext.new()
	hash.start(HashingContext.HASH_SHA256)
	hash.update(str(image.get_size()).to_utf8_buffer())
	hash.update(bytes)
	return hash.finish().hex_encode()


func fail(message: String) -> void:
	push_error(message)
	quit(1)
