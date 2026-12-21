# 01 — Prompt Enhancement and Unwanted Elements

**What to build:** Tarif zenginleştirilir ve "kask olmasın" gibi istenmeyen öğeler GameArtCraft tarafından prompta dönüştürülerek uygulanır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [60.02 Decide How Unwanted Elements Become Prompt Text](02-decide-how-unwanted-elements-become-prompt-text.md) — seçilen istenmeyen öğe dönüşümü.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

**Scope condition:** [60.02 kararı](02-decide-how-unwanted-elements-become-prompt-text.md) istenmeyen öğelerin prompta dönüştürülme biçimini belirler; 60.01 bu biçimi uygular.

- [ ] Kullanıcının tarifi iyileştirilir ve kask olmasın isteği gerçek gönderilen promptta uygulanır.
- [ ] Ayrı negatif prompt parametresi kullanılmaz.

[Phase Specification](../spec.md)
