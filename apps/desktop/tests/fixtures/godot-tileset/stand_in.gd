extends SceneTree

const EDGE := 16
const CORNERS := [
	TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER,
	TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER,
	TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER,
	TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER,
]
const PLATFORM_BITS := [
	TileSet.CELL_NEIGHBOR_TOP_SIDE,
	TileSet.CELL_NEIGHBOR_RIGHT_SIDE,
	TileSet.CELL_NEIGHBOR_BOTTOM_SIDE,
	TileSet.CELL_NEIGHBOR_LEFT_SIDE,
	TileSet.CELL_NEIGHBOR_TOP_RIGHT_CORNER,
	TileSet.CELL_NEIGHBOR_BOTTOM_RIGHT_CORNER,
	TileSet.CELL_NEIGHBOR_BOTTOM_LEFT_CORNER,
	TileSet.CELL_NEIGHBOR_TOP_LEFT_CORNER,
]
const PLATFORM_MASKS := [
	38, 76, 110, 23, 139, 46, 95, 155, 191, 255,
	223, 137, 77, 55, 205, 19, 175, 127, 239, 78, 27, 141, 39, 0,
	4, 2, 8, 1, 6, 12, 10, 5, 3, 9, 14, 7, 13, 11, 15, 47, 79,
	31, 143, 111, 63, 207, 159,
]
const ATLAS := "res://gameartcraft/proof.png"
const TILE_SET := "res://gameartcraft/proof.tres"


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() != 2 or args[0] not in ["terrain", "platform23", "platform47"] or args[1] not in ["old", "new"]:
		push_error("Pass terrain, platform23 or platform47, followed by old or new.")
		quit(1)
		return
	var platform := args[0] != "terrain"
	var columns := 12 if platform else 8
	var tiles := TileSet.new()
	tiles.tile_size = Vector2i(EDGE, EDGE)
	tiles.add_terrain_set()
	tiles.set_terrain_set_mode(0, TileSet.TERRAIN_MODE_MATCH_CORNERS_AND_SIDES if platform else TileSet.TERRAIN_MODE_MATCH_CORNERS)
	tiles.add_terrain(0)
	tiles.set_terrain_name(0, 0, "Platform" if platform else "Upper")
	if not platform:
		tiles.add_terrain(0)
		tiles.set_terrain_name(0, 1, "Lower")
	var atlas := TileSetAtlasSource.new()
	atlas.texture_region_size = tiles.tile_size
	var size := Vector2i(columns, 5 if platform else 4) * EDGE
	var sheet := Image.create_empty(size.x, size.y, false, Image.FORMAT_RGBA8)
	var preview := ImageTexture.create_from_image(sheet)
	atlas.texture = preview
	tiles.add_source(atlas, 0)
	var bits: Array = PLATFORM_BITS if platform else CORNERS
	for index in (53 if platform else 32):
		if args[0] == "platform23" and index >= 23 and index < 47:
			continue
		var coords := Vector2i(index % columns, index / columns)
		var mask := index % 16
		if platform:
			var tile := index if index < 47 else (2 if index < 50 else 9)
			mask = PLATFORM_MASKS[tile]
		atlas.create_tile(coords)
		var data := atlas.get_tile_data(coords, 0)
		data.terrain_set = 0
		data.terrain = 0 if platform or mask == 15 else 1
		for bit in bits.size():
			data.set_terrain_peering_bit(bits[bit], 0 if mask & (1 << bit) else (-1 if platform else 1))
		for y in EDGE:
			for x in EDGE:
				var quadrant := int(x >= EDGE / 2) + 2 * int(y >= EDGE / 2)
				var bit: int = [7, 4, 6, 5][quadrant] if platform else 3 - quadrant
				var high := bool(mask & (1 << bit))
				var color := Color("#3b9456") if high else Color("#85563c")
				if args[1] == "new":
					color = Color("#6aa7eb") if high else Color("#b682c1")
				if (x + y) % 5 == 0:
					color = color.lightened(0.15)
				sheet.set_pixelv(coords * EDGE + Vector2i(x, y), color)
	var err := DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path("res://gameartcraft"))
	if err == OK:
		err = sheet.save_png(ATLAS)
	if err == OK and args[1] == "old":
		var texture := ImageTexture.create_from_image(sheet)
		texture.take_over_path(ATLAS)
		atlas.texture = texture
		err = ResourceSaver.save(tiles, TILE_SET)
		if err == OK:
			err = ResourceSaver.set_uid(TILE_SET, ResourceUID.create_id())
	if err != OK:
		push_error(error_string(err))
	quit(0 if err == OK else 1)
