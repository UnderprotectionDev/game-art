# 01 — Complete the Local Workflow Offline

**What to build:** İnternet veya oturum yokken kullanıcı mevcut projeden içe alınan görseli yerel grid, chroma, renk, silgi ve ölçekle düzeltir, onaylar, PNG alır.

**Blocked by:**

- [17.02 Browse the Project Gallery](../../17-library/tickets/02-browse-the-project-gallery.md) — yeniden açılabilen proje galerisi.
- [18.01 Validate the Exported PNG](../../18-png-export/tickets/01-validate-the-exported-png.md) — doğrulanmış onaylı PNG teslimi.
- [15.02 Create a Local Color Variant](../../15-palette-color-tools/tickets/02-create-a-local-color-variant.md) — kaynak renkleri korunan onaylı varyant.
- [16.01 Manual Cleanup](../../16-manual-cleanup/tickets/01-manual-cleanup.md) — silgi ve geri alma ile temizlenmiş aday.
- [04.03 Close and Reopen a Project](../../04-projects/tickets/03-close-and-reopen-a-project.md) — tekrar açılabilen proje kayıtları.
- [14.02 Adjust the Alpha Threshold from the Preserved Source](../../14-background-transparency/tickets/02-adjust-the-alpha-threshold-from-the-preserved-source.md) — yerel chroma-key ile temizlenmiş görsel ve çevrimdışı eşik ayarı.

**Status:** ready-for-agent

**Start condition:** MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Acceptance Record](../../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

- [ ] İçe aktarılan PNG yerel araçlarla düzeltilip onaylanır ve dışa aktarılır; yeniden açılışta erişilebilir kalır.
- [ ] Bağlantı kesikken proje açılır, galeri kullanılır, harici PNG içe alınır; grid, chroma-key, eşik, renk, silgi/geri alma, tam sayı ölçek, onay ve dışa aktarım tamamlanır. Yeniden açıldığında kaynak ve sonuç erişilir, AI iş günlüğünde yeni gönderim yoktur.

[Phase Specification](../spec.md)
