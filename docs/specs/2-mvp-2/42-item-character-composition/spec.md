# 42 — Item and Character Composition

## Problem Statement

Ayrı hazırlanan eşya karakterin elinde doğru konumda görünmeli.

## Solution

Ayrı üretilmiş eşya karakterin üzerine, örneğin kılıç eline, tek sprite olarak yerleştirilir.

## User Stories

1. Oyun geliştiricisi olarak kılıcı karakter üzerine yerleştirmek istiyorum. Böylece tek sprite alabilirim.
2. Oyun geliştiricisi olarak birleşimi incelemek istiyorum. Böylece konumu karakter üzerinde değerlendirebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

İki onaylı görsel girdi olarak korunur. Yerleştirme sonucu bağımsız bir sprite adayıdır.

## Testing Decisions

Kılıcı şövalyenin eline yerleştirip yeni aday ile iki özgün görseli karşılaştır.

- Ayrı onaylı kılıç ve şövalye görseli kullanılarak elde uygun yerleşimli yeni bir sprite adayı hazırlanır, iki kaynak görsel korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` ve `characters` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Bu tek bileşik aday üretimidir; hareketli giysi katman seti veya karakter kartı kimliğiyle karıştırılmaz.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/42-item-character-composition/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Item and Character Composition](tickets/01-item-and-character-composition.md)
