# 61 — Quality Level Selection

## Problem Statement

Oturum desteklemediği hâlde kalite seçeneği sunulursa işin sonucu yanıltıcı olur.

## Solution

Mevcut App-server kaliteyi otomatik seçer. Native kalite kontrolü kullanılamaz gösterilir; normal üretim, ayrıntı tarifi ve yerel kalite iyileştirme ayrı kullanılabilir. Gelecekte belgelenmiş native seviyeler doğrulanırsa seçici açılır.

## User Stories

1. Oyun geliştiricisi olarak doğrulanmış kalite seviyesini seçmek istiyorum. Böylece desteklenen ayarla üretim yapabilirim.
2. Oyun geliştiricisi olarak kullanılabilirliği görmek istiyorum. Böylece desteksiz seçeneğe güvenmekten kaçınabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Mevcut App-server native quality parametresi sunmuyor (auto). Seçici kapalı ve normal üretim devam eder; ayrıntı prompt’u, taslak/final tarifi ve mevcut grid/palet/HD yerel iyileştirmeleri gerçek model kalite düzeyi olarak etiketlenmez. Önizleme ve kaynak korunur; ayrı SR yalnız 59’daki yöntem kullanılabilir olduğunda sunulur. Bu faz ikinci bir kalite motoru kurmaz.

## Testing Decisions

Mevcut native seçicinin kapalı davranışını ve bağımsız yerel iyileştirmeyi doğrula; gelecekte destek eklenirse gerçekten iletilen native değer ayrı doğrulanır.

- Güncel App-server’da native kalite kapalı, normal üretim çalışır ve quality alanı gönderilmez. Ayrıntı tarifi ve yerel iyileştirme ayrı; yerel işlem 0 yeni AI isteği.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Aynı GPT Image modeli kullanılır; native kalite desteğinin yokluğu yerel kalite iyileştirme ve normal üretim kabulünü engellemez; yalnız gelecekte desteklenen native seçimin olumlu testi koşulludur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/61-quality-level/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Quality Level Selection](tickets/01-quality-level-selection.md)
