# 02 — Evaluate Layer Separation Methods

**What to build:** Ayrı kaynak katman ve marker-guided görünür ayırma tercihidir; semantik sınır doğruluğu ürün örneklerinde açıkça ölçülür. AI ile katman isteme, yerel yarı otomatik ayırma ve elle maske örnek görsellerde karşılaştırılır ve yöntem yazılı olarak seçilir.

**Blocked by:**

- [07.01 Single PNG Import](../../../mvp-01-single-image-production/07-png-import/tickets/01-single-png-import.md) — örnek görselleri projeye alan yerel içe aktarma.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

- [ ] Ağaç, dağ ve gökyüzü içeren en az iki örnek sahne her yöntemle katmanlara ayrılır ve çıktılar kaydedilir.
- [ ] Her yöntem için katman sınırlarındaki hatalı piksel oranı, ağaç arkasında açılan boşluk ve AI istek sayısı karşılaştırılır.
- [ ] Yazılı karar seçilen yöntemi, çevrimdışı çalışıp çalışmadığını ve kullanıcının sınırı elle düzeltme yolunu içerir.
- [ ] Bilinen görünür ownership ile otomatik/işaretli ayırma doğruluğunu ayrı ölç; belirsiz katmanı onay istemeden kabul etme.
- [ ] Bilinen ownership fixture’ında işaretsiz/işaretli hata oranı ayrı ölçülür; elle düzeltme sonrası tüm görünür piksellerin tek katmana atanması ve reassembly exact karşılaştırılır. Örtülü alanlar ayrı bilinmeyen/üretilen adaydır.

[Phase Specification](../spec.md)
