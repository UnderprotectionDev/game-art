# 02 — Verify Project Memory and Library

**What to build:** Paketlenmiş uygulamada aynı örnek proje üzerinde [MVP 4 senaryosunu](../../../../prd/mvp-04-project-memory-and-library.md#senaryo) yürüt ve aşama kabul kaydını hazırla.

**Blocked by:**

- [68.02 Start Generation from an Asset Task](../../68-asset-task-list/tickets/02-start-generation-from-an-asset-task.md)
- [70.01 Fulfilling Asset Tasks from an Archive](../../70-archive-task-match/tickets/01-fulfilling-asset-tasks-from-an-archive.md)
- [71.01 Project Canvas](../../71-project-canvas/tickets/01-project-canvas.md)
- [72.01 Multiple Style Profiles and Theme Assignment](../../72-multi-style-profiles/tickets/01-multiple-style-profiles-and-theme-assignment.md)
- [74.02 Pin the Input Versions Used by a Job](../../74-generation-context/tickets/02-pin-the-input-versions-used-by-a-job.md)
- [75.01 Reusing Previous Generation Settings](../../75-reuse-generation-settings/tickets/01-reusing-previous-generation-settings.md)
- [76.01 Version History](../../76-version-history/tickets/01-version-history.md)
- [77.01 Trash](../../77-trash/tickets/01-trash.md)
- [78.01 Using Assets Across Projects](../../78-cross-project-assets/tickets/01-using-assets-across-projects.md)
- [79.01 Delivery Status](../../79-delivery-status/tickets/01-delivery-status.md)
- [80.01 Retention and Cleanup](01-retention-and-cleanup.md)

**Status:** blocked — kapsam ticket’ları ve paketli kabul bekliyor

**Start condition:** [MVP 3 paket kabulü (66.02)](../../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlanır.

- [ ] Arşivden seçilen klip ilgili ihtiyacı karşılar ve disk çıkarıldıktan sonra oynar. Eşleşmeyen ihtiyaç üretim bekler. Canvas ilişkileri, stil atamaları ve proje kuralları yeniden açılır.
- [ ] İşe gönderilecek bağlam ve kullanılan sürümler üretim kaydıyla eşleşir. Önceki ayarlar ayrı bir yeni işte kullanılabilir.
- [ ] Sürüm geri yükleme, çöp kutusu, iki projede farklı seçilmiş revizyon, teslim durumu ve saklama davranışı yeniden açılışta doğrulanır.
- [ ] Ağ ve Codex oturumu kapalıyken bu aşamanın yerel arşiv, kütüphane, bağlam ve sürüm işlemleri çalışır. İş günlüğünde AI gönderimi yoktur.
- [ ] Her kapsam maddesi için kullanılan proje, gözlenen sonuç ve kanıt yolu kaydedilir. Açık koşulsuz ölçüt varsa MVP 4 kabulü açık kalır.

[Phase Specification](../spec.md)
