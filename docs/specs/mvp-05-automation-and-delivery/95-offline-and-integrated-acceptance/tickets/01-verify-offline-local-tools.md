# 01 — Verify Offline Local Tools Across Releases

**What to build:** MVP'nin çevrimdışı davranışı korunurken MVP 2–5’te eklenen dilimleme ve kalite kontrolü gibi yerel araçlar da internet veya Codex oturumu olmadan çalışır. Önceki MVP’lerin yerel kabul kayıtlarını ilişkilendir ve aynı pakette tüm yerel yolları tekrar çalıştır.

**Blocked by:**

- [21.01 Complete the Local Workflow Offline](../../../mvp-01-single-image-production/21-offline-local-work/tickets/01-complete-the-local-workflow-offline.md) — çevrimdışı açma, düzenleme, onay ve teslim yolu.
- [64.01 Irregular Sprite Sheet Slicing](../../../mvp-03-art-production-and-editing/64-irregular-sheet-slicing/tickets/01-irregular-sprite-sheet-slicing.md) — çevrimdışı düzensiz sheet dilimleme.
- [66.01 Pre-Delivery Quality Control](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/01-pre-delivery-quality-control.md) — yerel teslim kalite kontrolü.
- [23.04 Align Pivots and Feet](../../../mvp-02-godot-game-assets/23-clip-editing/tickets/04-align-pivots-and-feet.md) — çevrimdışı sınama için Align Pivots and Feet çıktısı.
- [24.01 Sprite Sheet Creation](../../../mvp-02-godot-game-assets/24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — çevrimdışı sınama için Sprite Sheet Creation çıktısı.
- [27.02 Preview Tile Seams](../../../mvp-02-godot-game-assets/27-tileset-terrain/tickets/02-preview-tile-seams.md) — çevrimdışı sınama için Preview Tile Seams çıktısı.
- [28.02 Flag Atlases with Changed Sources](../../../mvp-02-godot-game-assets/28-terrain-transitions/tickets/02-flag-atlases-with-changed-sources.md) — çevrimdışı sınama için Flag Atlases with Changed Sources çıktısı.
- [29.01 Godot 4 Tileset Delivery](../../../mvp-02-godot-game-assets/29-godot-tileset/tickets/01-godot-4-tileset-delivery.md) — çevrimdışı sınama için Godot 4 Tileset Delivery çıktısı.
- [36.01 Nine-Slice Panel and Title Preview](../../../mvp-02-godot-game-assets/36-nine-slice/tickets/01-nine-slice-panel-and-title-preview.md) — çevrimdışı sınama için Nine-Slice Panel and Title Preview çıktısı.
- [38.01 Godot 4 UI Theme Delivery](../../../mvp-02-godot-game-assets/38-godot-theme/tickets/01-godot-4-ui-theme-delivery.md) — çevrimdışı sınama için Godot 4 UI Theme Delivery çıktısı.
- [39.03 Check Color Fringing and Transparency on Two Backgrounds](../../../mvp-02-godot-game-assets/39-vfx/tickets/03-check-color-fringing-and-transparency-on-two-backgrounds.md) — çevrimdışı sınama için Check Color Fringing and Transparency on Two Backgrounds çıktısı.
- [53.03 Deliver a BMFont](../../../mvp-03-art-production-and-editing/53-pixel-font/tickets/03-deliver-a-bmfont.md) — çevrimdışı sınama için Deliver a BMFont çıktısı.
- [55.01 Parallax Preview and Layer Correction](../../../mvp-03-art-production-and-editing/55-parallax/tickets/01-parallax-preview-and-layer-correction.md) — çevrimdışı sınama için Parallax Preview and Layer Correction çıktısı.
- [56.01 Godot 4 Parallax2D Delivery](../../../mvp-03-art-production-and-editing/56-godot-parallax/tickets/01-godot-4-parallax2d-delivery.md) — çevrimdışı sınama için Godot 4 Parallax2D Delivery çıktısı.
- [57.01 Layered PSD Delivery](../../../mvp-03-art-production-and-editing/57-psd-layered-export/tickets/01-layered-psd-delivery.md) — çevrimdışı sınama için Layered PSD Delivery çıktısı.
- [65.01 Outlines, Shadows, and Dithering](../../../mvp-03-art-production-and-editing/65-outline-shadow-dither/tickets/01-outlines-shadows-and-dithering.md) — çevrimdışı sınama için Outlines, Shadows, and Dithering çıktısı.
- [88.01 Animation Media Export](../../88-animation-media-export/tickets/01-animation-media-export.md) — çevrimdışı sınama için Animation Media Export çıktısı.
- [89.01 Sprite Atlas and JSON Export](../../89-atlas-json/tickets/01-sprite-atlas-and-json-export.md) — çevrimdışı sınama için Sprite Atlas and JSON Export çıktısı.
- [90.01 PNG Frame Sequence Export](../../90-frame-sequence/tickets/01-png-frame-sequence-export.md) — çevrimdışı sınama için PNG Frame Sequence Export çıktısı.
- [91.01 Aseprite Delivery](../../91-aseprite-export/tickets/01-aseprite-delivery.md) — çevrimdışı sınama için Aseprite Delivery çıktısı.
- [92.01 Filename Templates](../../92-naming-templates/tickets/01-filename-templates.md) — çevrimdışı sınama için Filename Templates çıktısı.
- [93.01 Batch Export](../../93-batch-export/tickets/01-batch-export.md) — çevrimdışı sınama için Batch Export çıktısı.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] İnternet kesikken MVP'nin yerel akışı yeniden sınanır.
- [ ] Grid, ölçek, palet, sheet dilimleme ve kalite kontrolü çalışır.
- [ ] Yeni yerel araçlar gereksiz AI işi veya oturum gereksinimi oluşturmaz.
- [ ] Ağ ve Codex oturumu kapalıyken kayıtlı girdilerle timeline/onion skin, sheet paketleme, dikiş ve eski atlas önizlemesi, 9-slice, iki zeminde VFX kontrolü, parallax önizlemesi ve kontur/gölge/dithering denenir. Yerel teslimlerde Godot, BMFont, PSD, Aseprite, medya, atlas/JSON, PNG dizisi, adlandırma ve toplu dışa aktarım sonuçları açılır. Her işlem için AI gönderim sayısı sıfırdır.

[Phase Specification](../spec.md)
