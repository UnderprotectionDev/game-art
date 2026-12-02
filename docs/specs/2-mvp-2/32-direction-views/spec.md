# 32 — Four- and Eight-Direction Character Views

## Problem Statement

Kamera açısı ile karakterin bakış yönü karışınca bütün yönleri yeniden üretmek gerekebilir.

## Solution

Karakterin dört veya sekiz yönü üretilir; kamera açısı ile bakış yönü ayrı izlenir ve kullanıcı yalnız reddettiği yönü yeniler.

## User Stories

1. Oyun geliştiricisi olarak dört veya sekiz görünüm istemek istiyorum. Böylece aynı karakteri farklı yönlerde kullanabilirim.
2. Oyun geliştiricisi olarak reddedilen yönü yenilemek istiyorum. Böylece onayladığım görünümleri koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

Kamera açısı ve bakış yönü ayrı kaydedilir. Onay ve yeniden üretim tek yöne uygulanır.

### Uygulama kuralları

Kamera açısı ve görünüş yönü ayrı tutulur. Her yön ayrı onaylı referans, ortak Target Size, palet ve baseline ile hazırlanır. Başın, kalkanın ve asimetrik ekipmanın yönü görsel onay ister; ayna çevirmesi kamera açısı garantisi değil. Reddedilen görünüş tek başına yeniden üretilir ve onaylananlar korunur.

## Testing Decisions

Dört ve sekiz yönlü setlerde bir yönü reddet ve diğer onayların korunduğunu gözle.

- Onaylı karakterden dört ve sekiz yön görünümü hazırlanır; kamera açısı ile bakış yönü ayrı tutulur, reddedilen yön yenilenirken diğer onaylar korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `characters` ve `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Statik görünümler klip zamanlaması içermez; yönlü animasyon ve Godot klip teslimi ayrı fazdır.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/32-direction-views/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Four- and Eight-Direction Character Views](tickets/01-four-and-eight-direction-character-views.md)
