# 02 — Decide How Unwanted Elements Become Prompt Text

**What to build:** GPT Image’da negatif prompt parametresi yoktur; istenmeyen öğelerin prompta nasıl dönüştürüleceği (GEN-024) açık karardır. Seçenekler “kask olmasın” örneğiyle denenip yazılı olarak karara bağlanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — gerçek gönderilen promptu kaydeden üretim.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] “Kask olmasın” isteği en az iki farklı prompt dönüşümüyle denenir ve gerçek gönderilen promptlar ile sonuçlar kaydedilir.
- [ ] Her dönüşümde istenmeyen öğenin sonuçta görünüp görünmediği karşılaştırılır.
- [ ] Yazılı karar seçilen dönüşümü içerir; açık kararlar belgesindeki madde güncellenmek üzere işaretlenir.

[Phase Specification](../spec.md)
