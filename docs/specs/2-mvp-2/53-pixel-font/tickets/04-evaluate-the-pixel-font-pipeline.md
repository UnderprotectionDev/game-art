# 04 — Evaluate the Pixel Font Pipeline

**What to build:** Piksel font için Rust çekirdeğinde kullanılacak glif hazırlama ve atlas yöntemi açık karardır. “Görev eşyaları” metni ve Türkçe glifler üzerinde seçenekler denenip yazılı olarak karara bağlanır.

**Blocked by:**

- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] “Görev eşyaları” metni için glifler seçeneklerle hazırlanır; harf başına genişlik ve aralık kaydedilir.
- [ ] Eksik Türkçe gliflerin mevcut çizgi kalınlığında tamamlanabildiği her seçenek için değerlendirilir.
- [ ] Yazılı karar seçilen yöntemi ve hangi adımın yerel, hangisinin AI ile yapıldığını içerir.

[Phase Specification](../spec.md)
