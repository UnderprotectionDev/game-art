# 01 — Four- and Eight-Direction Character Views

**What to build:** Karakterin dört veya sekiz yönü üretilir; kamera açısı ile bakış yönü ayrı izlenir ve kullanıcı yalnız reddettiği yönü yeniler.

**Blocked by:**

- [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.
- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md) — önceki teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [ ] Onaylı karakterden dört ve sekiz yön görünümü hazırlanır.
- [ ] Kamera açısı ile bakış yönü ayrı tutulur, reddedilen yön yenilenirken diğer onaylar korunur.
- [ ] Sekiz yönün görsel yön ve ekipman doğruluğunu ayrı onayla; palet, hedef ölçü ve baseline’ı yerelde denetle.

[Phase Specification](../spec.md)
