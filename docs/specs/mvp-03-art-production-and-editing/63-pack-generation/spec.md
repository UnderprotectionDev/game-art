# 63 — Asset Pack Generation

## Problem Statement

Birlikte kullanılacak eşyaları tek tek tarif etmek setin uyumunu zorlaştırıyor.

## Solution

Tek bir brief'ten birbiriyle uyumlu asset seti üretilir.

## User Stories

1. Oyun geliştiricisi olarak tek brief’ten set üretmek istiyorum. Böylece uyumlu adaylar alabilirim.
2. Oyun geliştiricisi olarak seti birlikte incelemek istiyorum. Böylece oyunum için uygun eşyaları seçebilirim.

## Implementation Decisions

Bu yetenek MVP 3 kapsamındadır.

Bir brief ortak setin girdisidir. Üretilen eşyalar aday olarak değerlendirilir.

## Testing Decisions

Aynı brief’ten gelen eşyaları birlikte açıp setin uyumunu incele.

- Tek brief'ten birlikte kullanılabilecek uyumlu bir eşya seti elde edilir, kullanıcı oluşan adayları değerlendirebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` ve `jobs` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Reçete içi ilk örnek onayı veya koşullu toplu akış ayrı özelliktir; genel isteği tekrar kullanma kapsamı yoktur.

## Further Notes

- [Product Requirements](../../../prd/mvp-03-art-production-and-editing.md)
- [MVP 2 paket kabulü (39.04)](../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında MVP 3 çalışması başlar.

### Local Tickets

- [01 — Asset Pack Generation](tickets/01-asset-pack-generation.md)
