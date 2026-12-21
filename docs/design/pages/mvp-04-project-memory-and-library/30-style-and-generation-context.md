# 30 · Style & Generation Context

Ortak: [DS](../design-system.md) · [Art Direction](../mvp-01-single-image-production/03-art-direction.md) · [Composer](../mvp-01-single-image-production/04-generation-composer.md) · [Generation Record](../mvp-01-single-image-production/08-library-and-asset-detail.md#083--generation-record--lineage). Stil profilleri, işe gönderilen girdiler ve önceki ayarların yeniden kullanımı.

**Yüzey sınırı:** Art Direction, Composer ve Generation Record farklı anlarda aynı girdileri gösterir. 30.1 Art Direction’daki profil ve tema varsayılanı, 30.2 formdaki gönderim bağlamı ve kayıttaki gönderim kanıtı, 30.3 Generation Record’dan ayarların yeni forma yüklenmesidir. Proje kuralları 29.2’de kaydedilir.

**Paper çizim durumu (21 Aralık 2026):** [30 · Style & Generation Context](https://app.paper.design/file/01MABXWXF7702PYJ4KFD4YP98G/Pa1) hazır; ekran artboard’ları planlandı, henüz çizilmedi.

| Ekran | Ne çizilir |
| --- | --- |
| 30.1 · Profiles and theme defaults | Alevli/Buz profilleri, tema varsayılanı, iş için Off |
| 30.2 · Review and pin input versions | Referans sürümü, kural, gönderilen girdi kanıtı |
| 30.3 · Reuse generation settings | Yüklenen ayarlar, desteklenmeyen alanlar, saklı çıktı |

## 30.1 · Profiles and theme defaults

**Artboard’lar**

- [ ] `30.1 · Art Direction · Alevli and Buz in separate collections · 1440`
- [ ] `30.1 · Art Direction · Buz theme default and per-job profile Off · 1440`

### İçerik ve eylemler

Alevli ve Buz profillerini aynı projede sakla ve ayrı tema koleksiyonlarına varsayılan ata. Koleksiyondan açılan üretimde kullanılan varsayılan profil görünür ve bu iş için kapatılabilir.

### Durumlar

Tema varsayılanı, değiştirilen profil ve Off.

**İlgili ticket** [72.01](../../../specs/mvp-04-project-memory-and-library/72-multi-style-profiles/tickets/01-multiple-style-profiles-and-theme-assignment.md)

## 30.2 · Review and pin input versions

**Artboard’lar**

- [ ] `30.2 · Generation Context · Pinned armor reference and removable rule · 1440`
- [ ] `30.2 · Generation Context · Same path with old and current versions · 1440`
- [ ] `30.2 · Generation Context · Record with sent and unverified inputs · 1440`

### İçerik ve eylemler

Gönderilecek referans dosyası/sürümü ve kural metni formda görünür. Açı kuralı yalnız bu işten çıkarılabilir; bağlanmamış hikâye notu gönderilmez. Aynı yoldaki kaynak değiştiğinde eski işin girdileri korunur ve yeni işte eski/güncel sürüm seçilir. Gönderilen hash ve gerçek inputImages kanıtı ayrı gösterilir.

### Durumlar

Eski veya güncel sürüm seçili, kural dışarıda, girdi gönderilmedi veya araç metadata’sı doğrulanamadı.

**İlgili ticket’lar** [74.01](../../../specs/mvp-04-project-memory-and-library/74-generation-context/tickets/01-review-the-context-sent-to-a-job.md) · [74.02](../../../specs/mvp-04-project-memory-and-library/74-generation-context/tickets/02-pin-the-input-versions-used-by-a-job.md)

## 30.3 · Reuse generation settings

**Artboard’lar**

- [ ] `30.3 · Generation Record · Previous settings copied to a new form · 1440`
- [ ] `30.3 · Generation Record · Open stored output at identical bytes · 1440`
- [ ] `30.3 · Generation Record · Loaded settings with unsupported fields · 1440`

### İçerik ve eylemler

Önceki prompt, referans ve ayarları formda yükle. Kullanıcı başlatınca yeni Generation Job oluşur. Birebir mevcut çıktı için saklı PNG/Revision açılır. Destekli yerel tarif tekrarı kaynak, maske/eşleme ve algoritma sürümüyle ayrı yerel işlemdir.

### Durumlar

Ayarlar yüklendi, eski kayıttaki desteklenmeyen seçenekler gösterildi, kullanıcı başlatmayı bekliyor veya saklı çıktı açıldı. Yeni AI sonucu yeniden üretilebilirlik garantisi taşımaz.

**İlgili ticket** [75.01](../../../specs/mvp-04-project-memory-and-library/75-reuse-generation-settings/tickets/01-reusing-previous-generation-settings.md)

**Spec** [72](../../../specs/mvp-04-project-memory-and-library/72-multi-style-profiles/spec.md) · [74](../../../specs/mvp-04-project-memory-and-library/74-generation-context/spec.md) · [75](../../../specs/mvp-04-project-memory-and-library/75-reuse-generation-settings/spec.md)
