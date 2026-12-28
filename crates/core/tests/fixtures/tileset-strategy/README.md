# 27.03 tileset and terrain experiment

Eleven image requests went through the product's own `Projects`, `Connection` and `Jobs` with the local Codex session. The guide picture was imported, approved and sent as the Reference. The [decision](../../../../../docs/specs/mvp-02-godot-game-assets/27-tileset-terrain/tickets/03-evaluate-tileset-and-terrain-transition-algorithms.md) explains the result.

## Requests

| # | Source | Art type | Guide | Time | Turn ended | Stored |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | [platform-text](platform-text.png) | pixelArt | none | 65 s | completed | half size, nearest |
| 2 | [platform-guide-7x7](platform-guide-7x7.png) | pixelArt | guide-7x7.png | 65 s | completed | whole |
| 3 | [platform-guide-12x6](platform-guide-12x6.png) | pixelArt | guide-12x6.png | 42 s | completed | half size, nearest |
| 4 | texture-grass | pixelArt | none | 52 s | completed | none |
| 5 | [texture-dirt](texture-dirt.png) | pixelArt | none | 48 s | completed | whole |
| 6 | [texture-rock-hd](texture-rock-hd.png) | hd | none | 60 s | interrupted | 836 x 836 pixels from 209, 209 |
| 7 | [platform-snow](platform-snow.png) | pixelArt | guide-7x7.png | 55 s | interrupted | whole |
| 8 | [platform-moss-hd](platform-moss-hd.png) | hd | guide-7x7.png | 60 s | completed | whole |
| 9 | [texture-grass-calm](texture-grass-calm.png) | pixelArt | none | 66 s | interrupted | whole |
| 10 | [platform-snow-even](platform-snow-even.png) | pixelArt | guide-7x7.png | 49 s | completed | whole |
| 11 | [platform-guide-5x5](platform-guide-5x5.png) | pixelArt | guide-5x5.png | 51 s | completed | half size, nearest |

One more sheet, [platform-moss-low](platform-moss-low.png), comes from the finished app: the first candidate of the hand test after 27.02 (pixelArt, the product's own guide and prompt, 46 s, completed, whole). Its ground starts lower than on the others, 9 of 64 pixels inside the tile. It shows why the join rule follows the outline of the art instead of a fixed part of the tile. It is not part of the evidence below.

The JSON next to each Source holds the exact prompt, the hashes of the original and the stored PNG, and the Job outcome. Three turns ended as `interrupted` after their verified PNG had arrived. The cause was not investigated. `texture-grass` was too noisy at tile size and was replaced by `texture-grass-calm`, so only its record is kept.

[design-sample-ground.png](design-sample-ground.png) is the approved design's sample ground. The tests use it to confirm that the join rule accepts the design's own art.

## Evidence

| Pictures | Measurements |
| --- | --- |
| [Forest](joins-platform-guide-7x7.png), [layered snow](joins-platform-snow.png), [even snow](joins-platform-snow-even.png), [HD moss](joins-platform-moss-hd.png): cut only, faded, quarters, chosen cut. Joins that do not match are red. | `joins-*.json` |
| [Textures](textures.png), tiled 3 × 3: crop, prompt only, fade, chosen cut. Rows are grass, dirt and rock. | `textures.json` |
| [Grass and dirt transitions](transitions.png): chosen uneven border, alpha fade, quarters. | `transitions.json` |
| [Tiles made without a request](local-tiles.png): thin ground, repeated ground, the same ground with extra tiles. | `local-tiles.json` |
| Guide and text-only sheets. | `sheets.json` |

Contrast compares the colour change over a seam with the change inside the art. 1 looks like any other place. A value far below 1 means blur. Outline steps are left out.

## Replay offline

```sh
cargo test -p gameartcraft-core --locked --test tileset_strategy_replay
```

Set `GAC_TILESET_REPLAY_OUTPUT` to a scratch directory to write the pictures and measurements there instead of comparing them.

## Capture again

`write_guides` writes the guide pictures to `GAC_TILESET_OUTPUT` and sends nothing. `capture_tileset_strategy` sends one request per case. `GAC_TILESET_CASES` names a JSON list of cases with `name`, `prompt`, `guide` and `artType`.

```sh
export GAC_TILESET_OUTPUT=<fresh output directory>
cargo test -p gameartcraft-core --locked --test tileset_strategy_real write_guides -- --ignored --exact
export GAC_TEST_CODEX=<absolute path to codex executable>
export GAC_TEST_REAL_GENERATION=1
export GAC_TILESET_CASES=<cases file>
cargo test -p gameartcraft-core --locked --test tileset_strategy_real capture_tileset_strategy -- --ignored --exact --nocapture
```
