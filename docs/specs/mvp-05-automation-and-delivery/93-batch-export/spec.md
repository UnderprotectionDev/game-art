# 93 — Batch Export

## Problem Statement

Birden çok onaylı revizyonu ayrı ayrı teslim etmek tekrar gerektiriyor.

## Solution

Seçilen teslimler tek işlemde toplu dışa aktarılır.

## User Stories

1. Oyun geliştiricisi olarak teslimleri birlikte seçmek istiyorum. Böylece tek işlemde dışa aktarabilirim.
2. Oyun geliştiricisi olarak her sonucu kaynağıyla eşlemek istiyorum. Böylece istenen formatı doğrulayabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

Toplu işlem yalnız seçilen onaylı revizyonları hedeflenen formatlara aktarır.

## Testing Decisions

Birden çok varlığın teslimini başlat ve her dosyayı seçilen revizyon ve formatla karşılaştır.

- Birden çok seçilen onaylı revizyondan çıktılar tek dışa aktarma işlemiyle üretilir; her sonuç seçilen varlık ve formatla eşleşir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Toplu AI üretimi veya onaysız aday dışa aktarımı değildir; ayrı üretim ve onay işlemleri tetiklenmez.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Batch Export](tickets/01-batch-export.md)
