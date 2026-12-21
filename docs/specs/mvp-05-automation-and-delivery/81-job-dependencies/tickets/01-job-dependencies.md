# 01 — Job Dependencies

**What to build:** Bir iş, bağlı olduğu iş tamamlanınca başlar; örneğin karakter bitince animasyon başlar.

**Blocked by:**

- [05.01 Track Queue and Candidate Slot Progress](../../../mvp-01-single-image-production/05-generation-jobs/tickets/01-track-queue-and-candidate-slot-progress.md) — iş, aday sırası ve gönderim günlüğü.
- [22.01 Generate Motion from a Preset or Description](../../../mvp-02-godot-game-assets/22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 4 paket kabulü (80.02)](../../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlanır.

- [ ] Karakter üretimi devam ederken animasyon işi bekler.
- [ ] Bağlı önkoşul tamamlanınca ilgili adım başlayabilir ve işi tekrar açmaz.
- [ ] Önkoşul sürerken proje yeniden açıldığında bağlı iş bekler. Önkoşul tamamlanınca gönderim bir kez yapılır.

[Phase Specification](../spec.md)
