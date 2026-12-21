# 03 — Evaluate Tileset and Terrain Transition Algorithms

**What to build:** Rust çekirdeğinde tileset ve arazi geçişleri için kullanılacak yerel algoritmalar açık karardır. Platformer tileset'i ve çim–toprak geçişi üzerinde seçenekler denenip yazılı olarak karara bağlanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — örnek tile adaylarını üreten üretim.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md) — önceki teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [ ] Örnek platformer tile setinde tile bölme ve dikiş giderme seçenekleri uygulanır; döşenmiş önizlemede kalan dikişler kaydedilir.
- [ ] Çim–toprak geçişi için seçenekler ortak taban tile ile denenir ve geçiş uyumu karşılaştırılır.
- [ ] Yazılı karar seçilen algoritmaları ve hangi adımın yerel, hangisinin AI ile yapıldığını içerir.
- [ ] Karşı kenar piksel eşitliği, geçiş atlası uyumlu komşuları ve gerçek doku tekrarını ölç; yanlış veya estetik olarak kötü dikiş onay gerektirir.

[Phase Specification](../spec.md)
