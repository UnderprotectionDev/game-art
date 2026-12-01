# 01 — Job Dependencies

**What to build:** Bir iş, bağlı olduğu iş tamamlanınca başlar; örneğin karakter bitince animasyon başlar.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](../../../1-mvp/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.
- [22.01 Generate Motion from a Preset or Description](../../22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Karakter üretimi devam ederken animasyon işi bekler.
- [ ] Bağlı önkoşul tamamlanınca ilgili adım başlayabilir ve işi tekrar açmaz.
- [ ] Önkoşul sürerken proje yeniden açıldığında bağlı iş bekler. Önkoşul tamamlanınca gönderim bir kez yapılır.

[Phase Specification](../spec.md)
