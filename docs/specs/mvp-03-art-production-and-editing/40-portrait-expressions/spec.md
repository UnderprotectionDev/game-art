# 40 — Portrait and Expression Set

## Problem Statement

Aynı karakterin ifadelerini birbirinden bağımsız onaylamam gerekiyor.

## Solution

Aynı karakterin portresi ve ayrı yüz ifadeleri uyumlu, onaylanabilir bir görsel set olarak üretilir.

## User Stories

1. Oyun geliştiricisi olarak portre ve ifadeler üretmek istiyorum. Böylece karaktere uygun bir set hazırlayabilirim.
2. Oyun geliştiricisi olarak ifadeleri karşılaştırmak istiyorum. Böylece uyumlu sonuçları onaylayabilirim.

## Implementation Decisions

Bu yetenek MVP 3 kapsamındadır.

Portre ve ifade adayları aynı karakter referansına dayanır. Her görsel ayrı değerlendirilebilir.

## Testing Decisions

Portre ve ifade setini birlikte açıp kimlik uyumunu ve seçilen adayın onayını incele.

- Şövalyenin portresi ve farklı yüz ifadeleri bir arada incelenir, uygun adayları ayrı kullanılabilir görsel olarak onaylanabilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `characters` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Diyalog portre seti üretir; dudak senkronu veya hareket aktarımı kapsamı değildir.

## Further Notes

- [Product Requirements](../../../prd/mvp-03-art-production-and-editing.md)
- [MVP 2 paket kabulü (39.04)](../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında MVP 3 çalışması başlar.

### Local Tickets

- [01 — Portrait and Expression Set](tickets/01-portrait-and-expression-set.md)
