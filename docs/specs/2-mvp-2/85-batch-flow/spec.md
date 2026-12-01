# 85 — Batch and Conditional Workflows

## Problem Statement

On eşyalık pakette ilk örnek yanlışsa kalan dokuzunu üretmek istemiyorum.

## Solution

Reçete bir liste/koşula göre işleri yürütür: on eşyalık pakette ilk örnek onaylanana kadar diğer dokuz iş bekler; onaylanan ayarlarla kalan dokuz başlar ve ilk örnek pakete yalnız bir kez girer.

## User Stories

1. Oyun geliştiricisi olarak ilk örneği tek başına sınamak istiyorum. Böylece ayarları geri kalan işe yaymadan düzeltebilirim.
2. Oyun geliştiricisi olarak onaydan sonra devam etmek istiyorum. Böylece örneği tek kez içeren paketi alabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/85-batch-flow/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Batch and Conditional Workflows](tickets/01-batch-and-conditional-workflows.md)
