extends SceneTree

# Paints with the call behind Godot's terrain brush and compares what the
# engine drew. Arguments after --: the atlas PNG, its tile size, the PNG to write.

const COLUMNS := 8
const TILES := 32
const UPPER := 0
const LOWER := 1
const MAP := Vector2i(18, 12)
# No tile ends in empty space, so the brush leaves the rim of a filled area
# open. The rim lies outside the part that is checked.
const MARGIN := Vector2i(2, 2)
const CORNERS := {
	TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER: 1,
	TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER: 2,
	TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER: 4,
	TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER: 8,
}

var errors: Array[String] = []
var result := {"engine": Engine.get_version_info().string, "grounds": []}


func _initialize() -> void:
	run.call_deferred()


func finish() -> void:
	result["errors"] = errors
	result["ok"] = errors.is_empty()
	print(JSON.stringify(result))
	quit(0 if errors.is_empty() else 1)


func terrain_set(image: Image, edge: int) -> TileSet:
	var tiles := TileSet.new()
	tiles.tile_size = Vector2i(edge, edge)
	tiles.add_terrain_set()
	tiles.set_terrain_set_mode(0, TileSet.TERRAIN_MODE_MATCH_CORNERS)
	tiles.add_terrain(0)
	tiles.add_terrain(0)
	var atlas := TileSetAtlasSource.new()
	atlas.texture = ImageTexture.create_from_image(image)
	atlas.texture_region_size = Vector2i(edge, edge)
	tiles.add_source(atlas, 0)
	for index in TILES:
		var coords := Vector2i(index % COLUMNS, index / COLUMNS)
		var corners := index % 16
		atlas.create_tile(coords)
		var data := atlas.get_tile_data(coords, 0)
		data.terrain_set = 0
		# The brush paints whole cells, so only a full tile stands for the upper one.
		data.terrain = UPPER if corners == 15 else LOWER
		for corner: int in CORNERS:
			data.set_terrain_peering_bit(
				corner, UPPER if corners & CORNERS[corner] else LOWER
			)
	return tiles


func rect(from: Vector2i, size: Vector2i) -> Array[Vector2i]:
	var cells: Array[Vector2i] = []
	for y in size.y:
		for x in size.x:
			cells.append(from + Vector2i(x, y))
	return cells


# Strokes a user could make on a ground filled with the other texture.
func grounds() -> Dictionary:
	var path := rect(Vector2i(0, 6), Vector2i(6, 3))
	path.append_array(rect(Vector2i(5, 4), Vector2i(7, 3)))
	path.append_array(rect(Vector2i(11, 2), Vector2i(7, 3)))
	var island := rect(Vector2i(5, 3), Vector2i(6, 5))
	island.append_array(rect(Vector2i(9, 6), Vector2i(4, 3)))
	return {
		"path": {"base": UPPER, "paint": LOWER, "cells": path},
		"island": {"base": LOWER, "paint": UPPER, "cells": island},
	}


func check_ground(name: String, layer: TileMapLayer, sheet: Image, edge: int) -> Dictionary:
	var joins := 0
	var broken := 0
	var mismatched := 0
	var used := {}
	for y in MAP.y:
		for x in MAP.x:
			var cell := Vector2i(x, y)
			var here := layer.get_cell_atlas_coords(cell)
			if here.x < 0:
				errors.append("%s: the brush left cell %s empty." % [name, cell])
				continue
			var index := here.y * COLUMNS + here.x
			used[index + 1] = true
			for step: Vector2i in [Vector2i.RIGHT, Vector2i.DOWN]:
				var there := layer.get_cell_atlas_coords(cell + step)
				if there.x < 0:
					continue
				joins += 1
				var other := there.y * COLUMNS + there.x
				var aside := step == Vector2i.RIGHT
				var mine := [index >> 2 & 1, index & 1] if aside else [index >> 1 & 1, index & 1]
				var next := [other >> 3 & 1, other >> 1 & 1] if aside else [other >> 3 & 1, other >> 2 & 1]
				if mine != next:
					mismatched += 1
					errors.append("%s: tiles %d and %d do not meet at %s." % [name, index + 1, other + 1, cell])
					continue
				for pixel in edge:
					var first := here * edge + (Vector2i(edge - 1, pixel) if aside else Vector2i(pixel, edge - 1))
					var second := there * edge + (Vector2i(0, pixel) if aside else Vector2i(pixel, 0))
					if sheet.get_pixelv(first) != sheet.get_pixelv(second):
						broken += 1
						break
	if mismatched > 0 or broken > 0:
		errors.append("%s: %d corners and %d edges do not meet." % [name, mismatched, broken])
	var numbers := used.keys()
	numbers.sort()
	return {"name": name, "joins": joins, "mismatched": mismatched, "broken": broken, "tiles": numbers}


func run() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 3:
		errors.append("Pass the atlas, the tile size and the output PNG after --.")
		finish()
		return
	var edge := int(args[1])
	var sheet := Image.load_from_file(args[0])
	if sheet == null or sheet.get_size() != Vector2i(COLUMNS, TILES / COLUMNS) * edge:
		errors.append("The atlas is not 8 by 4 tiles.")
		finish()
		return
	sheet.convert(Image.FORMAT_RGBA8)
	var tiles := terrain_set(sheet, edge)
	var view := MAP * edge
	var proof := Image.create_empty(view.x, view.y * 2, false, Image.FORMAT_RGBA8)
	var shown := 0
	for name: String in grounds():
		var ground: Dictionary = grounds()[name]
		var viewport := SubViewport.new()
		viewport.size = view
		viewport.transparent_bg = true
		viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		root.add_child(viewport)
		var layer := TileMapLayer.new()
		layer.tile_set = tiles
		viewport.add_child(layer)
		layer.set_cells_terrain_connect(rect(-MARGIN, MAP + MARGIN * 2), 0, ground.base)
		layer.set_cells_terrain_connect(ground.cells, 0, ground.paint)
		result.grounds.append(check_ground(name, layer, sheet, edge))
		for frame in 3:
			await process_frame
		var drawn := viewport.get_texture().get_image()
		drawn.convert(Image.FORMAT_RGBA8)
		var differing := 0
		for y in view.y:
			for x in view.x:
				var coords := layer.get_cell_atlas_coords(Vector2i(x / edge, y / edge))
				if coords.x < 0:
					continue
				if drawn.get_pixel(x, y) != sheet.get_pixelv(coords * edge + Vector2i(x % edge, y % edge)):
					differing += 1
		if differing > 0:
			errors.append("%s: Godot drew %d pixels differently." % [name, differing])
		proof.blit_rect(drawn, Rect2i(Vector2i.ZERO, view), Vector2i(0, view.y * shown))
		shown += 1
		viewport.queue_free()
	proof.save_png(args[2])
	finish()
