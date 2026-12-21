# 01 — Quality Level Selection

**What to build:** Mevcut App-server kaliteyi otomatik seçer. Native kalite kontrolü kullanılamaz gösterilir; normal üretim, ayrıntı tarifi ve yerel kalite iyileştirme ayrı kullanılabilir. Gelecekte belgelenmiş native seviyeler doğrulanırsa seçici açılır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../mvp-01-single-image-production/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** [MVP 2 paket kabulü (39.04)](../../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlanır.

**Scope condition:** Native kalite şu an yok; gelecekte gerçek seviyeler doğrulanırsa ayrı native sözleşme ve test eklenir.

- [ ] Native kalite seçici kapalı; normal üretim çalışır ve provider isteğine quality seviyesi eklenmez.
- [ ] Ayrıntı tarifi veya taslak/final prompt ayarı native model kalitesi gibi gösterilmez; otomatik ek AI işi oluşturmaz.
- [ ] Mevcut yerel grid/palet/HD iyileştirme ayrı aday/önizleme olarak gösterilir; hedef ölçü, alfa, kaynak ve kullanıcı onayı doğrulanır. Yalnız yerel işlem 0 AI isteği; SR ancak ilgili mevcut yöntem sağlandığında sunulur.

[Phase Specification](../spec.md)
