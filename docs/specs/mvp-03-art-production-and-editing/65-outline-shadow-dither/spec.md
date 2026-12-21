# 65 — Outlines, Shadows, and Dithering

## Problem Statement

Yerel stil düzeltmeleri için yeni AI işi açmak gereksiz.

## Solution

Görsele yerel olarak iç/dış kontur, gölge ve dithering eklenir.

## User Stories

1. Oyun geliştiricisi olarak kontur, gölge ve dithering uygulamak istiyorum. Böylece adayı çevrimdışı hazırlayabilirim.
2. Oyun geliştiricisi olarak sonucu onaydan önce görmek istiyorum. Böylece kaynağı koruyarak seçim yapabilirim.

## Implementation Decisions

Bu yetenek MVP 3 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-03-art-production-and-editing.md)
- [MVP 2 paket kabulü (39.04)](../../mvp-02-godot-game-assets/39-vfx/tickets/04-verify-ui-and-vfx-delivery.md) olumlu sonuçlandığında MVP 3 çalışması başlar.

### Local Tickets

- [01 — Outlines, Shadows, and Dithering](tickets/01-outlines-shadows-and-dithering.md)
