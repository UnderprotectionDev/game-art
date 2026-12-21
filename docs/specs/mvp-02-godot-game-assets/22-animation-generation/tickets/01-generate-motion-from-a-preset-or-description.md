# 01 — Generate Motion from a Preset or Description

**What to build:** Kullanıcı yürüyüş presetini seçebilir veya özel hareketi metinle anlatabilir; oluşan karelerin düzeni ve hareket tutarlılığı değerlendirilebilir.

**Blocked by:**

- [13.01 Approve a New Asset](../../../mvp-01-single-image-production/13-candidate-approval/tickets/01-approve-a-new-asset.md) — ilk onaylı Asset ve Revision.
- [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — görsel referansla yeni aday üretimi.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [22.03 Decide the Frame Generation Strategy](03-decide-the-frame-generation-strategy.md) — seçilen kare üretim stratejisi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

**Scope condition:** [22.03 kararı](03-decide-the-frame-generation-strategy.md) kare kare üretimi seçerse her kare ayrı aday olarak gelir; tek sheet üretimini seçerse sheet yerel olarak karelere bölünür. Tek kare yenileme (22.02) seçilen yola göre uygulanır.

- [ ] Hareket presetinden ya da serbest tariften karakter klibi üretilir.
- [ ] Hazır “yürüme” hareketi seçilerek onaylı şövalyeden klip adayı üretilir.
- [ ] Hareket metinle tarif edilerek ayrı bir klip adayı üretilir.

[Phase Specification](../spec.md)
