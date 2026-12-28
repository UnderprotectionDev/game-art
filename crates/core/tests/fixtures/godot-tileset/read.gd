# Prints what Godot itself reads from a delivered TileSet, one line per fact.
# godot --headless --path <project> -s read.gd -- res://gameartcraft/x.tres
extends SceneTree

const SIDES := {
	"right_side": TileSet.CELL_NEIGHBOR_RIGHT_SIDE,
	"bottom_right_corner": TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER,
	"bottom_side": TileSet.CELL_NEIGHBOR_BOTTOM_SIDE,
	"bottom_left_corner": TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER,
	"left_side": TileSet.CELL_NEIGHBOR_LEFT_SIDE,
	"top_left_corner": TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER,
	"top_side": TileSet.CELL_NEIGHBOR_TOP_SIDE,
	"top_right_corner": TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER,
}

func _initialize() -> void:
	for path in OS.get_cmdline_user_args():
		var tiles: TileSet = load(path)
		var source: TileSetAtlasSource = tiles.get_source(0)
		print("FACT set ", tiles.tile_size, " mode ", tiles.get_terrain_set_mode(0), " sources ", tiles.get_source_count())
		print("FACT picture ", source.texture.resource_path, " ", source.texture.get_size(), " region ", source.texture_region_size)
		for terrain in tiles.get_terrains_count(0):
			print("FACT terrain ", terrain, " ", tiles.get_terrain_name(0, terrain), " #", tiles.get_terrain_color(0, terrain).to_html(false))
		for index in source.get_tiles_count():
			var place := source.get_tile_id(index)
			for other in source.get_alternative_tiles_count(place):
				var id := source.get_alternative_tile_id(place, other)
				var data := source.get_tile_data(place, id)
				var bits := PackedStringArray()
				for side in SIDES:
					if data.is_valid_terrain_peering_bit(SIDES[side]) and data.get_terrain_peering_bit(SIDES[side]) >= 0:
						bits.append("%s=%d" % [side, data.get_terrain_peering_bit(SIDES[side])])
				print("FACT tile %d:%d/%d set %d terrain %d %s" % [place.x, place.y, id, data.terrain_set, data.terrain, " ".join(bits)])
	quit()
