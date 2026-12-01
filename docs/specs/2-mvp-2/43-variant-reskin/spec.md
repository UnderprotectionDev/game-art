# 43 — Asset Variants and Reskins

## Problem Statement

Mevsim veya giysi uyarlamasının kaynak asset’in yerine geçmesini istemiyorum.

## Solution

Mevcut asset'ten mevsim, renk, kıyafet veya stil uyarlaması gibi bağımsız kullanılacak varyantlar üretilir.

## User Stories

1. Oyun geliştiricisi olarak mevcut asset’ten varyant üretmek istiyorum. Böylece farklı görünümü deneyebilirim.
2. Oyun geliştiricisi olarak varyantı ayrı onaylamak istiyorum. Böylece iki varlığı da kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Varyant, kaynakla soy ilişkisi olan ayrı bir Asset olarak onaylanır.

## Testing Decisions

Kaynak ve yeni uyarlamayı birlikte açıp kimliklerini ve kaynak ilişkisini doğrula.

- Şövalyenin kış görünümü gibi yeni bağımsız kullanılabilir aday hazırlanır; onay sonucunda ayrı Asset oluşur, kaynak görsel değişmez.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` ve `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Aynı asset'in düzeltme revizyonu değildir. Yerel renk eşleme ve klip reskin'i ayrı yeteneklerdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/43-variant-reskin/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Asset Variants and Reskins](tickets/01-asset-variants-and-reskins.md)
