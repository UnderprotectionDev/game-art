# 31 — Character Card

## Problem Statement

Şövalyeye ait bağımsız çizim ve hareketleri projede birlikte bulmam gerekiyor.

## Solution

Aynı karaktere ait görünümler, pozlar, hareketler ve ekipman tek konu kaydında toplanır ve birlikte incelenir.

## User Stories

1. Oyun geliştiricisi olarak ilgili varlıkları karakter kartına bağlamak istiyorum. Böylece aynı öznenin çalışmalarını toplayabilirim.
2. Oyun geliştiricisi olarak pozları ve ekipmanı birlikte incelemek istiyorum. Böylece her varlığın kendi kimliğini koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 3. teslim diliminin ürün yolculuğuna katkı verir.

Kartın kabulünde portre ve ekipman için tekil PNG olarak içe alınıp onaylanan görseller kullanılabilir. Yürüyüş klibi ilk teslim diliminden gelir.

Kart ilişkileri Asset kimlikleri üzerinden kurulur. Portre ve ekipman için onaylı, içe alınmış PNG kullanılabilir.

## Testing Decisions

Şövalyenin kartından poza, görünüme, portreye, yürüyüşe ve ekipmana erişimi denetle.

- Şövalyenin poz, farklı görünüm, portre, hareket ve ekipmanları tek karakter altında bulunup karşılaştırılır; her bağımsız Asset kimliğini korur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `characters` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Character Card tek bir birleşik Asset değildir; karaktere bağlı klip, ekipman ve pozun üretim araçları ayrı özelliklerdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/31-character-card/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Character Card](tickets/01-character-card.md)
