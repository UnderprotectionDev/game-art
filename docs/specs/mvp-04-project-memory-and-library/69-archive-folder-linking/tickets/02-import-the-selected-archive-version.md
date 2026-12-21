# 02 — Import the Selected Archive Version

**What to build:** Kullanıcı oynatıp seçtiği arşiv sürümünü proje dosyalarına alır; kaynak diskin yokluğunda alınan klip oynarken alınmayan dosya ilişkisinin erişilemezliği anlaşılır.

**Blocked by:**

- [69.01 Catalog an Archive in Place](01-catalog-an-archive-in-place.md) — kaynak yollarıyla kataloglanmış arşiv.
- [04.03 Close and Reopen a Project](../../../mvp-01-single-image-production/04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.

**Status:** ready-for-agent

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Sadece seçilen sürüm proje içinde korunur; disk çıkarıldığında oynar, alınmayan adayın kaynağına erişilemediği gösterilir.
- [ ] 600 çizimlik harici disk yerinde kataloglanır; aynı adlı klipler yollarıyla ayrılır, yalnız seçilen sürüm içe alınır. Disk çıkarılıp proje yeniden açıldığında alınan klip oynar ve diğer kaynak erişilemez görünür.

[Phase Specification](../spec.md)
