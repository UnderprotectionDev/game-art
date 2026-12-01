# 62 — Staged Generation

## Problem Statement

Uzun bir üretimde gerçekten sağlanan ara sonuçları görebilmem gerekiyor.

## Solution

PRD 0 ara görsel desteğini doğrularsa üretim aşamaları görünür; doğrulanmadığında aşamalı üretim kullanılamaz gösterilir ve yalnız buna bağlı kabul testi uygulanmaz.

## User Stories

1. Oyun geliştiricisi olarak destek varsa ara görselleri izlemek istiyorum. Böylece işin gidişini değerlendirebilirim.
2. Oyun geliştiricisi olarak final adayı ayırt etmek istiyorum. Böylece tamamlanan sonucu seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Ara sonuçlar ile final aday ayrı gösterilir. Ara görüntü desteği bulunmadığında yeni istekle görüntü taklidi yapılmaz.

## Testing Decisions

Destekli bir işin gerçek ara ve son görsellerini izle. Desteksiz yolda kontrolün durumunu incele.

- PRD 0 ara görsel desteğini doğruladıysa iş sürerken ara sonuçlar izlenir ve final aday ayrı görünür; doğrulanmadıysa kontrol kullanılamaz gösterilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` ve `jobs` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Süreç görüntüleme yalnız doğrulanan yeteneğe bağlıdır; destek yokken yapay ara görsel üretimi veya yeni AI işleri açılmaz.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/62-staged-generation/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Staged Generation](tickets/01-staged-generation.md)
