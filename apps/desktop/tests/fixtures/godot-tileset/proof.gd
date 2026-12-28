extends SceneTree

const SCENE := "res://proof.tscn"
const NEIGHBOURS := [
	[Vector2i.RIGHT, TileSet.CELL_NEIGHBOR_RIGHT_SIDE, TileSet.CELL_NEIGHBOR_LEFT_SIDE,
		TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER, TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER,
		TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER, TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER],
	[Vector2i.DOWN, TileSet.CELL_NEIGHBOR_BOTTOM_SIDE, TileSet.CELL_NEIGHBOR_TOP_SIDE,
		TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER, TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER,
		TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER, TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER],
]

const SURROUNDINGS := {
	TileSet.CELL_NEIGHBOR_RIGHT_SIDE: Vector2i(1, 0),
	TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER: Vector2i(1, 1),
	TileSet.CELL_NEIGHBOR_BOTTOM_SIDE: Vector2i(0, 1),
	TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER: Vector2i(-1, 1),
	TileSet.CELL_NEIGHBOR_LEFT_SIDE: Vector2i(-1, 0),
	TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER: Vector2i(-1, -1),
	TileSet.CELL_NEIGHBOR_TOP_SIDE: Vector2i(0, -1),
	TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER: Vector2i(1, -1),
}


func _initialize() -> void:
	run.call_deferred()


func run() -> void:
	var args := OS.get_cmdline_user_args()
	var scene := load(SCENE) as PackedScene
	if scene == null:
		fail("Could not load the saved scene.")
		return
	var proof := scene.instantiate()
	if args.size() != 2:
		proof.free()
		fail("Pass check or add-physics with a layer, or render with the PNG path.")
		return
	if args[0] == "render":
		await render(proof, args[1])
		return
	var layer := proof.get_node_or_null(args[1]) as TileMapLayer
	if layer == null or layer.tile_set == null or layer.get_used_cells().is_empty():
		proof.free()
		fail("The saved scene has no painted TileSet cells.")
		return
	if args[0] == "check":
		check(layer)
		proof.free()
	elif args[0] == "add-physics":
		var tiles := layer.tile_set
		var path := tiles.resource_path
		var uid := ResourceLoader.get_resource_uid(path)
		tiles.add_physics_layer()
		tiles.set_physics_layer_collision_layer(tiles.get_physics_layers_count() - 1, 8)
		var error := ResourceSaver.save(tiles)
		if error == OK and uid != ResourceUID.INVALID_ID:
			error = ResourceSaver.set_uid(path, uid)
		proof.free()
		if error != OK:
			fail("Could not save the TileSet physics layer: %s." % error)
			return
		quit()
	else:
		proof.free()
		fail("Pass check, add-physics or render.")


func fail(message: String) -> void:
	push_error(message)
	quit(1)


func point(value: Vector2i) -> Array:
	return [value.x, value.y]


func describe(data: TileData) -> Dictionary:
	var bits := {}
	for neighbour in TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER + 1:
		if data.is_valid_terrain_peering_bit(neighbour):
			bits[neighbour] = data.get_terrain_peering_bit(neighbour)
	return {"terrainSet": data.terrain_set, "terrain": data.terrain, "bits": bits}


func check(layer: TileMapLayer) -> void:
	var tiles := layer.tile_set
	var uid := ResourceLoader.get_resource_uid(tiles.resource_path)
	var sources: Array[int] = []
	var terrain_tiles: Array = []
	for index in tiles.get_source_count():
		sources.append(tiles.get_source_id(index))
	sources.sort()
	for id in sources:
		var atlas := tiles.get_source(id) as TileSetAtlasSource
		if atlas == null:
			fail("The proof requires atlas sources.")
			return
		var coords: Array[Vector2i] = []
		for index in atlas.get_tiles_count():
			coords.append(atlas.get_tile_id(index))
		coords.sort()
		for at in coords:
			var alternatives: Array[int] = []
			for index in atlas.get_alternative_tiles_count(at):
				alternatives.append(atlas.get_alternative_tile_id(at, index))
			alternatives.sort()
			for alternative in alternatives:
				var data := describe(atlas.get_tile_data(at, alternative))
				data.merge({"sourceId": id, "atlas": point(at), "alternative": alternative})
				terrain_tiles.append(data)

	var cells: Array = []
	var occupied := layer.get_used_cells()
	occupied.sort()
	var missing := 0
	var joins := 0
	var mismatches: Array = []
	for cell in occupied:
		cells.append({
			"cell": point(cell),
			"sourceId": layer.get_cell_source_id(cell),
			"atlas": point(layer.get_cell_atlas_coords(cell)),
			"alternative": layer.get_cell_alternative_tile(cell),
		})
		var data := layer.get_cell_tile_data(cell)
		if data == null:
			missing += 1
			continue
		if data.terrain_set < 0:
			fail("A painted tile has no terrain set at %s." % cell)
			return
		var corners := tiles.get_terrain_set_mode(data.terrain_set) == TileSet.TERRAIN_MODE_MATCH_CORNERS
		for edge: Array in NEIGHBOURS:
			var neighbour: Vector2i = cell + edge[0]
			var other := layer.get_cell_tile_data(neighbour)
			if other == null:
				continue
			joins += 1
			var different := data.terrain_set != other.terrain_set
			if not different:
				for bit: int in ([3, 5] if corners else [1]):
					if data.get_terrain_peering_bit(edge[bit]) != other.get_terrain_peering_bit(edge[bit + 1]):
						different = true
			if different:
				mismatches.append([point(cell), point(neighbour)])
		if corners:
			continue
		# A side or corner is ground exactly where the map goes on.
		for neighbour: int in SURROUNDINGS:
			var to: Vector2i = SURROUNDINGS[neighbour]
			var goes_on: bool = layer.get_cell_tile_data(cell + to) != null
			if to.x != 0 and to.y != 0:
				goes_on = goes_on and layer.get_cell_tile_data(cell + Vector2i(to.x, 0)) != null \
					and layer.get_cell_tile_data(cell + Vector2i(0, to.y)) != null
			if goes_on != (data.get_terrain_peering_bit(neighbour) == data.terrain):
				mismatches.append([point(cell), point(cell + to)])

	var plan: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://paint-%s.json" % layer.name))
	if not plan is Dictionary:
		fail("Missing paint plan.")
		return
	var requested := {}
	for stroke: Dictionary in plan.strokes:
		var from := Vector2i(int(stroke.from[0]), int(stroke.from[1]))
		var to := Vector2i(int(stroke.to[0]), int(stroke.to[1]))
		for x in range(mini(from.x, to.x), maxi(from.x, to.x) + 1):
			for y in range(mini(from.y, to.y), maxi(from.y, to.y) + 1):
				requested[Vector2i(x, y)] = true
	var empty := 0
	for cell: Vector2i in requested:
		if layer.get_cell_tile_data(cell) == null:
			empty += 1
	var physics_layers: Array = []
	for index in tiles.get_physics_layers_count():
		physics_layers.append({
			"layer": tiles.get_physics_layer_collision_layer(index),
			"mask": tiles.get_physics_layer_collision_mask(index),
		})
	print(JSON.stringify({
		"engine": Engine.get_version_info().string,
		"uid": null if uid == ResourceUID.INVALID_ID else ResourceUID.id_to_text(uid),
		"sourceIds": sources,
		"cells": cells,
		"terrainTiles": terrain_tiles,
		"requested": requested.size(),
		"empty": empty,
		"missing": missing,
		"joins": joins,
		"mismatched": mismatches.size(),
		"mismatches": mismatches,
		"physicsLayers": physics_layers,
	}))
	quit()


func render(proof: Node2D, png: String) -> void:
	var viewport := SubViewport.new()
	var bounds := Rect2i()
	for layer: TileMapLayer in proof.find_children("*", "TileMapLayer"):
		var used := layer.get_used_rect().grow(1)
		var size := layer.tile_set.tile_size
		var area := Rect2i(Vector2i(layer.position) + used.position * size, used.size * size)
		bounds = area if bounds.size == Vector2i.ZERO else bounds.merge(area)
	viewport.size = bounds.size
	viewport.transparent_bg = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	viewport.add_child(proof)
	proof.position = -bounds.position
	await process_frame
	await RenderingServer.frame_post_draw
	var image := viewport.get_texture().get_image()
	if image == null or image.get_used_rect().has_area() == false:
		fail("Godot produced an empty render.")
		return
	if image.save_png(png) != OK:
		fail("Could not save the rendered map.")
		return
	var hash := HashingContext.new()
	hash.start(HashingContext.HASH_SHA256)
	hash.update(image.get_data())
	print(JSON.stringify({"png": png, "pixels": hash.finish().hex_encode(), "origin": point(bounds.position), "size": point(image.get_size())}))
	quit()
