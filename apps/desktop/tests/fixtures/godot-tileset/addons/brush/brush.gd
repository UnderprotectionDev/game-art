@tool
extends EditorPlugin

const SCENE := "res://proof.tscn"


func _ready() -> void:
	if OS.get_cmdline_user_args().has("paint"):
		run.call_deferred()


func frames(count: int) -> void:
	for frame in count:
		await get_tree().process_frame


func fail(message: String) -> void:
	push_error(message)
	get_tree().quit(1)


func run() -> void:
	var layer_name := OS.get_cmdline_user_args()[-1]
	var plan: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://paint-%s.json" % layer_name))
	if not plan is Dictionary:
		fail("Missing paint plan.")
		return
	var editor := get_tree().root
	editor.size = Vector2i(1600, 1000)
	await frames(60)
	EditorInterface.open_scene_from_path(SCENE)
	EditorInterface.set_main_screen_editor("2D")
	await frames(10)
	var scene := EditorInterface.get_edited_scene_root()
	var layer := scene.get_node_or_null(layer_name) as TileMapLayer if scene != null else null
	if layer == null or layer.tile_set == null:
		fail("The fixture has no TileMapLayer with a TileSet.")
		return
	# Painted at the origin, where the viewport shows it.
	layer.position = Vector2.ZERO
	EditorInterface.edit_node(layer)
	await frames(10)
	var base := EditorInterface.get_base_control()
	var terrain_panel := base.find_child("Terrains", true, false) as Control
	if terrain_panel == null:
		fail("The TileMap editor has no Terrains panel.")
		return
	var tab_bar: TabBar
	var tab_index := -1
	for child in terrain_panel.get_parent().find_children("*", "TabBar", true, false):
		var tabs := child as TabBar
		for index in tabs.tab_count:
			if tabs.get_tab_title(index) == "Terrains":
				tab_bar = tabs
				tab_index = index
	if tab_bar == null:
		fail("The TileMap editor has no Terrains tab.")
		return
	tab_bar.current_tab = tab_index
	await frames(5)
	var terrains := terrain_panel.find_children("*", "Tree", true, false)[0] as Tree
	var modes := terrain_panel.find_children("*", "ItemList", true, false)[0] as ItemList
	var port := EditorInterface.get_editor_viewport_2d()
	var canvas := port.get_parent().get_parent().find_children("*", "CanvasItemEditorViewport", false, false)[0] as Control
	if not terrain_panel.is_visible_in_tree():
		fail("The TileMap Terrains panel is not active.")
		return
	var history := get_undo_redo().get_history_undo_redo(get_undo_redo().get_object_history_id(layer))
	var start_version := history.get_version()
	for stroke: Dictionary in plan.strokes:
		var terrain: String = stroke.get("terrain", plan.terrain)
		var item := find_terrain(terrains.get_root(), terrain)
		if item == null:
			fail("Terrain not found: " + terrain)
			return
		item.get_parent().collapsed = false
		item.select(0)
		if modes.item_count == 0 or not modes.get_item_tooltip(0).begins_with("Connect mode:"):
			fail("The selected terrain has no Connect mode.")
			return
		modes.select(0)
		var from := Vector2i(int(stroke.from[0]), int(stroke.from[1]))
		var to := Vector2i(int(stroke.to[0]), int(stroke.to[1]))
		var left := mini(from.x, to.x)
		var right := maxi(from.x, to.x)
		var start := cell_position(canvas, port, layer, Vector2i(left, mini(from.y, to.y)))
		if not canvas.get_global_rect().has_point(start) or not canvas.get_global_rect().has_point(cell_position(canvas, port, layer, Vector2i(right, maxi(from.y, to.y)))):
			fail("Stroke is outside the 2D viewport: %s to %s." % [from, to])
			return
		# Godot draws the first drag segment from the previous motion event.
		send_motion(editor, start, start, 0)
		send_button(editor, start, true)
		var last := start
		for y in range(mini(from.y, to.y), maxi(from.y, to.y) + 1):
			var first_x := left if (y - mini(from.y, to.y)) % 2 == 0 else right
			var last_x := right if first_x == left else left
			for x: int in [first_x, last_x]:
				var next := cell_position(canvas, port, layer, Vector2i(x, y))
				if next != last:
					send_motion(editor, last, next, MOUSE_BUTTON_MASK_LEFT)
					last = next
		send_button(editor, last, false)
		await frames(2)
	if history.get_version() - start_version != plan.strokes.size() or layer.get_used_cells().is_empty():
		fail("The terrain brush did not commit an undo action for every stroke.")
		return
	layer.position = Vector2(plan.at[0], plan.at[1])
	# The headless renderer cannot capture a scene preview.
	EditorInterface.save_scene_as(SCENE, false)
	print(JSON.stringify({"brush": history.get_current_action_name(), "strokes": plan.strokes.size(), "cells": layer.get_used_cells().size()}))
	get_tree().quit()


func find_terrain(item: TreeItem, terrain: String) -> TreeItem:
	if item.get_metadata(0) is Dictionary and item.get_text(0) == terrain:
		return item
	for child in item.get_children():
		var found := find_terrain(child, terrain)
		if found != null:
			return found
	return null


func cell_position(canvas: Control, port: SubViewport, layer: TileMapLayer, cell: Vector2i) -> Vector2:
	return canvas.get_global_transform_with_canvas() * port.global_canvas_transform * layer.get_global_transform_with_canvas() * layer.map_to_local(cell)


func send_button(editor: Window, position: Vector2, pressed: bool) -> void:
	var button := InputEventMouseButton.new()
	button.position = position
	button.global_position = position
	button.button_index = MOUSE_BUTTON_LEFT
	button.button_mask = MOUSE_BUTTON_MASK_LEFT if pressed else 0
	button.pressed = pressed
	editor.push_input(button, true)




func send_motion(editor: Window, from: Vector2, to: Vector2, mask: int) -> void:
	var motion := InputEventMouseMotion.new()
	motion.position = to
	motion.global_position = to
	motion.relative = to - from
	motion.button_mask = mask
	editor.push_input(motion, true)
