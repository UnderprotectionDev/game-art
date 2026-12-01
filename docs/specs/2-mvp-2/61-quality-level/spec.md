# 61 — Quality Level Selection

## Problem Statement

Oturum desteklemediği hâlde kalite seçeneği sunulursa işin sonucu yanıltıcı olur.

## Solution

PRD 0 kalite seçimini doğruladıysa kullanıcı GPT Image’ın sunduğu seviyelerden seçim yapar; doğrulanmadıysa kalite kontrolü kullanılamaz gösterilir ve yalnız bu yeteneğe bağlı kabul testi uygulanmaz.

## User Stories

1. Oyun geliştiricisi olarak doğrulanmış kalite seviyesini seçmek istiyorum. Böylece desteklenen ayarla üretim yapabilirim.
2. Oyun geliştiricisi olarak kullanılabilirliği görmek istiyorum. Böylece desteksiz seçeneğe güvenmekten kaçınabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kalite seçicisi yalnız deneyde doğrulanan seviyeleri sunar. Destek bulunmadığında seçici kullanılamaz durumdadır.

## Testing Decisions

Destekli durumda seçimin gerçek üretim girdisine ulaştığını, diğer durumda kontrolün kullanılamadığını doğrula.

- PRD 0 kalite desteğini doğruladıysa doğrulanmış seviyelerden Hızlı taslak seçilip ilgili üretim girdisinde kullanıldığı görülür; doğrulanmadıysa kontrol kullanılamaz gösterilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Aynı GPT Image modeli kullanılır; kalite desteğinin yokluğu diğer özellikleri engellemez, yalnız ilgili kabul testi atlanır.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/61-quality-level/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Quality Level Selection](tickets/01-quality-level-selection.md)
