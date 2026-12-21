# 85 — Batch and Conditional Workflows

## Problem Statement

On eşyalık pakette ilk örnek yanlışsa kalan dokuzunu üretmek istemiyorum.

## Solution

Reçete bir liste/koşula göre işleri yürütür: on eşyalık pakette ilk örnek onaylanana kadar diğer dokuz iş bekler; onaylanan ayarlarla kalan dokuz başlar ve ilk örnek pakete yalnız bir kez girer.

## User Stories

1. Oyun geliştiricisi olarak ilk örneği tek başına sınamak istiyorum. Böylece ayarları geri kalan işe yaymadan düzeltebilirim.
2. Oyun geliştiricisi olarak onaydan sonra devam etmek istiyorum. Böylece örneği tek kez içeren paketi alabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

İlk örnek kabul edilince ayarları kalan dokuz işe uygulanır. Örnek tamamlanan pakete bir kez girer.

## Testing Decisions

Sandığı reddedip yenile, onaydan önce ve sonra istekleri say ve on eşyalık paketi aç.

- On eşyadan önce yalnız sandık üretilir; 1:1 inceleme ve 32×32 kontrolü sonrası ret ve ayar değişikliği yalnız sandığı yeniler. Onay sonrasında dokuz iş başlar, tamamlanmış pakette sandık bir kez bulunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `recipes` ve `jobs` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Onay öncesinde kalan dokuz iş için Codex isteği gönderilmez. Tek brief ile genel paket üretimi ayrı feature'dır.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Batch and Conditional Workflows](tickets/01-batch-and-conditional-workflows.md)
