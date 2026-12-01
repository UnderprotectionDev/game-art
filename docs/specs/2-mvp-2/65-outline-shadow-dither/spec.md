# 65 — Outlines, Shadows, and Dithering

## Problem Statement

Yerel stil düzeltmeleri için yeni AI işi açmak gereksiz.

## Solution

Görsele yerel olarak iç/dış kontur, gölge ve dithering eklenir.

## User Stories

1. Oyun geliştiricisi olarak kontur, gölge ve dithering uygulamak istiyorum. Böylece adayı çevrimdışı hazırlayabilirim.
2. Oyun geliştiricisi olarak sonucu onaydan önce görmek istiyorum. Böylece kaynağı koruyarak seçim yapabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Yerel görünüm işlemleri onay öncesi adayda birikir. Kaynak görsel korunur.

## Testing Decisions

Bağlantı kesikken kontur, gölge ve dithering uygula ve sonuçla kaynağı karşılaştır.

- Kullanıcı yerel araçlarla onaydan önce kontur, gölge ve dithering görünümünü düzenleyebilir; düzenlenmiş aday görüntülenir, kaynak değişmez ve iş çevrimdışı çalışır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Tam piksel çizim editörü, katmanlı editör veya AI yeniden üretimi değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/65-outline-shadow-dither/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Outlines, Shadows, and Dithering](tickets/01-outlines-shadows-and-dithering.md)
