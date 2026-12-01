# 24 — Sprite Sheet Creation

## Problem Statement

Klipte gizlediğim kareler paketlenirse oyundaki hareket önizlemeden sapar.

## Solution

Düzenlenmiş klibin görünür kareleri tek bir sprite sheet olarak paketlenir.

## User Stories

1. Oyun geliştiricisi olarak görünür kareleri paketlemek istiyorum. Böylece doğru sırada sprite sheet alabilirim.
2. Oyun geliştiricisi olarak hücre hizasını korumak istiyorum. Böylece oynatmada kaymayı önleyebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 1. teslim diliminin ürün yolculuğuna katkı verir.

Raster paket yalnız görünür kareleri kullanır. Hücre düzeni, sıra ve pivot hizası onaylı klipten okunur.

## Testing Decisions

Sheet hücreleri gizli kare içeren bir yürüyüşün onaylı oynatma sırasıyla karşılaştırılır.

- Düzenlenmiş yürüyüşün görünür kareleri sabit hücre düzenine doğru sıralanır; gizli kare paketlenmez, piksel ve pivot hizası korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `animations` ve `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Önceki altyapı: Faz 10’un RGBA fixture’ları.

## Out of Scope

- Sprite Sheet raster düzenidir; klibin süre ve oynatma bilgisi ayrı korunur. Düzensiz sheet'ten bileşen ayırmak ayrı fazdır.

## Further Notes

- [Phase Context](../../../workflow/2-mvp-2/24-sprite-sheet/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Sprite Sheet Creation](tickets/01-sprite-sheet-creation.md)
