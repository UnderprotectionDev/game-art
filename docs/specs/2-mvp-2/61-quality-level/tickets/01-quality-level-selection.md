# 01 — Quality Level Selection

**What to build:** Mevcut App-server kaliteyi otomatik seçer. Native kalite kontrolü kullanılamaz gösterilir; normal üretim, ayrıntı tarifi ve yerel kalite iyileştirme ayrı kullanılabilir. Gelecekte belgelenmiş native seviyeler doğrulanırsa seçici açılır.

**Blocked by:**

- [06.02 Generate Multiple Candidates from Text](../../../1-mvp/06-generation/tickets/02-generate-multiple-candidates-from-text.md) — tariften üretilen adaylar ve gerçek üretim girdileri.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) — UI ve VFX teslim diliminin kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** Native kalite şu an yok; gelecekte gerçek seviyeler doğrulanırsa ayrı native sözleşme ve test eklenir.

- [ ] Native kalite seçici kapalı; normal üretim çalışır ve provider isteğine quality seviyesi eklenmez.
- [ ] Ayrıntı tarifi veya taslak/final prompt ayarı native model kalitesi gibi gösterilmez; otomatik ek AI işi oluşturmaz.
- [ ] Mevcut yerel grid/palet/HD iyileştirme ayrı aday/önizleme olarak gösterilir; hedef ölçü, alfa, kaynak ve kullanıcı onayı doğrulanır. Yalnız yerel işlem 0 AI isteği; SR ancak ilgili mevcut yöntem sağlandığında sunulur.

[Phase Specification](../spec.md)
