# 76 — Version History

## Problem Statement

Bir düzenlemeden sonra önceki onaylı görünüme dönebilmem gerekiyor.

## Solution

Kullanıcı bir asset'in onaylı revizyonları arasında gezinir ve bir düzenlemeyi geri alır.

## User Stories

1. Oyun geliştiricisi olarak Revision’ları incelemek istiyorum. Böylece değişiklikleri karşılaştırabilirim.
2. Oyun geliştiricisi olarak önceki sürümü seçmek istiyorum. Böylece aynı Asset içinde geri dönebilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

Etkin sürüm seçimi aynı Asset’in değişmez Revision’ları arasında yapılır.

## Testing Decisions

Şövalyenin önceki sürümüne dönüp iki revizyonun içeriklerini yeniden aç.

- Kullanıcı şövalyenin önceki ve yeni onaylı Revision'larını inceler, önceki duruma döner; revizyonların değişmez içerikleri korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Aynı Asset kimliği altında sürüm seçimidir; ayrı varyantı birleştirmez, teslim dosyasına otomatik yeniden yazmaz.

## Further Notes

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Version History](tickets/01-version-history.md)
