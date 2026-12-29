# Adds what a user adds to a delivered TileSet, and saves it with Godot. Made
# the resaved-*.tres files here.
# godot --headless --path <project> -s extend.gd -- res://gameartcraft/x.tres
extends SceneTree

func _initialize() -> void:
	for path in OS.get_cmdline_user_args():
		var tiles: TileSet = load(path)
		var source: TileSetAtlasSource = tiles.get_source(0)
		tiles.add_physics_layer()
		tiles.add_custom_data_layer()
		tiles.set_custom_data_layer_name(0, "cost")
		tiles.set_custom_data_layer_type(0, TYPE_INT)
		var data := source.get_tile_data(Vector2i(2, 0), 0)
		data.add_collision_polygon(0)
		data.set_collision_polygon_points(0, 0, PackedVector2Array([Vector2(-8, -8), Vector2(8, -8), Vector2(8, 8)]))
		data.set_custom_data("cost", 3)
		data.probability = 0.5
		source.get_tile_data(Vector2i(3, 0), source.create_alternative_tile(Vector2i(3, 0))).flip_h = true
		tiles.add_terrain(0)
		var last := tiles.get_terrains_count(0) - 1
		tiles.set_terrain_name(0, last, "My \"own\"\nroad")
		tiles.set_terrain_color(0, last, Color(0.2, 0.4, 0.6))
		tiles.set_terrain_name(0, 0, "Renamed in Godot")
		tiles.add_source(TileSetScenesCollectionSource.new(), 7)
		var costs: Array[int] = [1, 2]
		tiles.set_meta("costs", costs)
		tiles.set_meta("notes", {"empty": null, "big": INF})
		assert(ResourceSaver.save(tiles, path) == OK)
		assert(ResourceSaver.set_uid(path, ResourceUID.text_to_id("uid://c8gameart0tiles")) == OK)
	quit()
