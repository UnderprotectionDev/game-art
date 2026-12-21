# 32 · Delivery Status & Retention

Ortak: [DS](../design-system.md) · [Library](../mvp-01-single-image-production/08-library-and-asset-detail.md) · [Export](../mvp-01-single-image-production/09-png-export.md) · [Trash](31-library-history-and-reuse.md#312--trash-and-restore). Elle işaretlenen teslim durumu ve proje saklama ayarı.

**Yüzey sınırı:** 32.1 Library içinde görünen Delivery Status, 32.2 proje bakımına ait saklama ve temizlik ayarıdır. Receipt için mevcut Export deseni kullanılır. Trash geri yükleme akışı 31.2 kapsamında kalır.

**Paper çizim durumu (21 Aralık 2026):** [32 · Delivery Status & Retention](https://app.paper.design/file/01MABXX0FM1XE39JH632HJXCX2/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 32.1 · Manual delivery status | Onay, dışa aktarım, elle teslim işareti |
| 32.2 · Retention and cleanup | Saklama süresi, süresi dolan ve korunan dosyalar |

## 32.1 · Manual delivery status

**Artboard’lar**

- [ ] `32.1 · Library · Approved and exported but not marked delivered · 1440`
- [ ] `32.1 · Library · Asset marked as used in game · 1440`

### İçerik ve eylemler

Onay ve dışa aktarım bilgisi yanında kullanıcının oyuna eklediğini belirttiği Delivery Status görünür. Kullanıcı işaretleyene kadar onaylı veya dışa aktarılmış Asset teslim edildi durumuna geçmez.

### Durumlar

Onaylı, dışa aktarılmış, elle teslim edildi olarak işaretli.

**İlgili ticket** [79.01](../../../specs/mvp-04-project-memory-and-library/79-delivery-status/tickets/01-delivery-status.md)

## 32.2 · Retention and cleanup

**Artboard’lar**

- [ ] `32.2 · Project Maintenance · Candidate and temporary file retention · 1440`
- [ ] `32.2 · Project Maintenance · Expired temporary item and protected files · 1440`

### İçerik ve eylemler

Aday ve geçici dosyalar için saklama süresini ayarla. Temizlik sonrası süresi dolmuş geçici örnek ile erişilebilir onaylı Revision, ona bağlı Source ve geçerli teslim ayrı görünür. Trash geri yükleme akışı [31.2](31-library-history-and-reuse.md) kapsamında kalır. Pinned iş girdileri, başka proje bağlantıları ve seçili arşiv içe aktarımlarıyla korunan dosya sınırı ürün uygulamasında netleştirilir. Reçete ara dosyalarının saklama ilişkisi MVP 5 kapsamına gelince ele alınır.

### Durumlar

Saklama ayarı, süresi dolan geçici veri, korunan dosyalar ve işlem hatası.

**İlgili ticket** [80.01](../../../specs/mvp-04-project-memory-and-library/80-retention-cleanup/tickets/01-retention-and-cleanup.md)

**Spec** [79](../../../specs/mvp-04-project-memory-and-library/79-delivery-status/spec.md) · [80](../../../specs/mvp-04-project-memory-and-library/80-retention-cleanup/spec.md)
