# 01 — Generate a Pixel Font

**What to build:** Piksel harflerden atlas hazırlanır ve kullanıcı kendi oyun metnini önizleyebilir; harf şekillerinin ve genişliğinin korunması yerel işleme deneyinde incelenir.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [53.04 Evaluate the Pixel Font Pipeline](04-evaluate-the-pixel-font-pipeline.md) — seçilen font hazırlama yöntemi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [53.04 kararı](04-evaluate-the-pixel-font-pipeline.md) glif hazırlama ve atlas yöntemini belirler; 53.01–53.03 bu yöntemi uygular.

- [ ] Oyun metnine uygun piksel font üretilir.
- [ ] Piksel fontuyla “Görev eşyaları” metni uygulamada önizlenir.

[Phase Specification](../spec.md)
