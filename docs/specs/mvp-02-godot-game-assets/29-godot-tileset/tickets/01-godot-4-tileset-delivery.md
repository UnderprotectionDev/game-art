# 01 — Godot 4 Tileset Delivery

**What to build:** Atlasla birlikte kuralları tanımlı TileSet gelir, fırça geçişleri otomatik yerleştirir. Yeni atlas aynı TileSet’i günceller ve boyanmış haritayı korur.

**Blocked by:**

- [28.02 Flag Atlases with Changed Sources](../../28-terrain-transitions/tickets/02-flag-atlases-with-changed-sources.md) — güncellenmiş kaynaktan yeniden hazırlanan atlas.
- [25.02 Redeliver to the Same Path](../../25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) — kararlı yola yeniden teslim ve korunmuş sahne bağlantıları.
- [25.01 Deliver to a Fixed Location in the Godot Project](../../25-godot-delivery/tickets/01-deliver-to-a-fixed-location-in-the-godot-project.md) — hedef Godot uyumluluk matrisi; ilgili format kendi gerçek import testinde doğrulanır.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [ ] Godot arazi fırçası, TileSet'teki komşuluk kurallarıyla geçişleri otomatik yerleştirir.
- [ ] Çim atlası yeniden teslim edilince mevcut harita korunur ve güncellenmiş çim görünür.

[Phase Specification](../spec.md)
