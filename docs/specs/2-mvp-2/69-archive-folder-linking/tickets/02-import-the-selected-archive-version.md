# 02 — Import the Selected Archive Version

**What to build:** Kullanıcı oynatıp seçtiği arşiv sürümünü proje dosyalarına alır; kaynak diskin yokluğunda alınan klip oynarken alınmayan dosya ilişkisinin erişilemezliği anlaşılır.

**Blocked by:**

- [69.01 Catalog an Archive in Place](01-catalog-an-archive-in-place.md) — kaynak yollarıyla kataloglanmış arşiv.
- [04.03 Close and Reopen a Project](../../../1-mvp/04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Sadece seçilen sürüm proje içinde korunur; disk çıkarıldığında oynar, alınmayan adayın kaynağına erişilemediği gösterilir.
- [ ] 600 çizimlik harici disk yerinde kataloglanır; aynı adlı klipler yollarıyla ayrılır, yalnız seçilen sürüm içe alınır. Disk çıkarılıp proje yeniden açıldığında alınan klip oynar ve diğer kaynak erişilemez görünür.

[Phase Specification](../spec.md)
