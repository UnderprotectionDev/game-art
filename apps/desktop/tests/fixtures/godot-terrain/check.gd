extends SceneTree

# Paints with the call behind Godot's terrain brush and compares what the
# engine drew. Arguments after --: the atlas PNG, its tile size, the PNG to write.

const COLUMNS := 8
const TILES := 32
const UPPER := 0
const LOWER := 1
const MAP := Vector2i(18, 12)
# No tile ends in empty space, so the brush leaves the outermost cells of a
# filled area empty. Only the open grounds show that rim.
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
		"path": {"base": UPPER, "paint": LOWER, "cells": path, "open": false},
		"island": {"base": LOWER, "paint": UPPER, "cells": island, "open": false},
		"open upper": {"base": UPPER, "cells": [], "open": true},
		"open lower": {"base": LOWER, "cells": [], "open": true},
	}


# Whether one of the four cells around a corner point is empty.
func is_open(layer: TileMapLayer, point: Vector2i) -> bool:
	for from: Vector2i in [Vector2i.ZERO, Vector2i.LEFT, Vector2i.UP, -Vector2i.ONE]:
		if layer.get_cell_source_id(point + from) < 0:
			return true
	return false


# Sides towards an empty cell where the tile itself ends in empty space.
func finished_sides(layer: TileMapLayer, cell: Vector2i, sheet: Image, edge: int) -> int:
	var from := layer.get_cell_atlas_coords(cell) * edge
	var last := edge - 1
	var count := 0
	for side: Vector2i in [Vector2i.LEFT, Vector2i.RIGHT, Vector2i.UP, Vector2i.DOWN]:
		if layer.get_cell_source_id(cell + side) >= 0:
			continue
		for along in edge:
			var at := Vector2i(along, along)
			if side.x != 0:
				at.x = last if side.x > 0 else 0
			else:
				at.y = last if side.y > 0 else 0
			if sheet.get_pixelv(from + at).a < 1.0:
				count += 1
				break
	return count


func check_ground(
	name: String, open: bool, layer: TileMapLayer, sheet: Image, edge: int
) -> Dictionary:
	var empty := 0
	var finished := 0
	var loose := 0
	var joins := 0
	var broken := 0
	var mismatched := 0
	var used := {}
	for y in MAP.y:
		for x in MAP.x:
			var cell := Vector2i(x, y)
			var here := layer.get_cell_atlas_coords(cell)
			if here.x < 0:
				empty += 1
				var on_rim := x == 0 or y == 0 or x == MAP.x - 1 or y == MAP.y - 1
				if not open or not on_rim:
					errors.append("%s: the brush left cell %s empty." % [name, cell])
				continue
			finished += finished_sides(layer, cell, sheet, edge)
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
					var across := Vector2i.DOWN if aside else Vector2i.RIGHT
					var settled := false
					for end in 2:
						if mine[end] != next[end] and not is_open(layer, cell + step + across * end):
							settled = true
					# Nothing fixes a corner next to an empty cell, so there the brush
					# may put two tiles side by side that do not meet.
					if open and not settled:
						loose += 1
						continue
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
	if finished > 0:
		errors.append("%s: %d tile sides end in empty space." % [name, finished])
	var numbers := used.keys()
	numbers.sort()
	return {
		"name": name,
		"empty": empty,
		"joins": joins,
		"mismatched": mismatched,
		"mismatchedAtRim": loose,
		"broken": broken,
		"tiles": numbers,
	}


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
	var proof := Image.create_empty(view.x, view.y * grounds().size(), false, Image.FORMAT_RGBA8)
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
		var margin := Vector2i.ZERO if ground.open else MARGIN
		layer.set_cells_terrain_connect(rect(-margin, MAP + margin * 2), 0, ground.base)
		if not ground.cells.is_empty():
			layer.set_cells_terrain_connect(ground.cells, 0, ground.paint)
		result.grounds.append(check_ground(name, ground.open, layer, sheet, edge))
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
