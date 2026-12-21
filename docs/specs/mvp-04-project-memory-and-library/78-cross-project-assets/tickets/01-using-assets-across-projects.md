# 01 — Using Assets Across Projects

**What to build:** Kullanıcı bir asset’i kopyalamadan başka projeye bağlar. Her proje seçtiği revizyonu korur ve yeni sürüme geçişi kullanıcı o proje için başlatır.

**Blocked by:**

- [04.03 Close and Reopen a Project](../../../mvp-01-single-image-production/04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.
- [13.02 Approve a Correction as a Revision](../../../mvp-01-single-image-production/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Kırmızı iksir iki projede farklı seçilmiş Revision'larla bağlı kalır.
- [ ] Birincideki düzeltme ikincinin seçimlerini bozmaz.
- [ ] İkinci kullanıcı isterse daha yeni sürüme geçebilir.
- [ ] İki proje kapatılıp yeniden açıldığında her biri seçtiği iksir sürümüne erişir.
- [ ] Bağlı kaynak erişilemezse seçilen Asset ve Revision kimliği korunur, kullanıcıya erişim durumu gösterilir. Başka bir sürüme sessiz geçiş yapılmaz.

[Phase Specification](../spec.md)
