# 76 — Version History

## Problem Statement

Bir düzenlemeden sonra önceki onaylı görünüme dönebilmem gerekiyor.

## Solution

Kullanıcı bir asset'in onaylı revizyonları arasında gezinir ve bir düzenlemeyi geri alır.

## User Stories

1. Oyun geliştiricisi olarak Revision’ları incelemek istiyorum. Böylece değişiklikleri karşılaştırabilirim.
2. Oyun geliştiricisi olarak önceki sürümü seçmek istiyorum. Böylece aynı Asset içinde geri dönebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/76-version-history/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Version History](tickets/01-version-history.md)
