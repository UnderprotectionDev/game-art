# 29 — Godot 4 Tileset Delivery

## Problem Statement

TileSet güncellemesi boyanmış haritayı bozarsa arazileri yeniden yerleştirmem gerekir.

## Solution

Atlasla birlikte kuralları tanımlı TileSet gelir, fırça geçişleri otomatik yerleştirir. Yeni atlas aynı TileSet’i günceller ve boyanmış haritayı korur.

## User Stories

1. Oyun geliştiricisi olarak Godot arazi fırçasını kullanmak istiyorum. Böylece geçişleri otomatik yerleştirebilirim.
2. Oyun geliştiricisi olarak atlası yeniden teslim etmek istiyorum. Böylece mevcut haritada yeni çimi görebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır. Kabul edilmiş 2. teslim diliminin ürün yolculuğuna katkı verir.

İkinci dilimin uçtan uca kanıtı tileset üretimi, dikiş önizlemesi, bağlantılı arazi geçişi ve gerçek motor arazisiyle tamamlanır.

Arazi komşuluğu TileSet ile teslim edilir. Atlas güncellemesi boyanmış hücrelerin bağını korur.

## Testing Decisions

Gerçek Godot 4.x editöründe arazi fırçasıyla boya, çimi yeniden teslim et ve aynı haritayı aç.

- Godot arazi fırçası, TileSet'teki komşuluk kurallarıyla geçişleri otomatik yerleştirir; çim atlası yeniden teslim edilince mevcut harita korunur ve güncellenmiş çim görünür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` ve `tilesets` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: teslim edilen dosyaların gerçek bir Godot 4 projesine içe aktarılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Önceki altyapı: Faz 25’in örnek Godot 4 projesi.

## Out of Scope

- Godot arazi kuralları gerçek 4.x import ile doğrulanır. Oyun içi harita düzenleyicisi veya başka motor entegrasyonu kapsam dışıdır.

- 2. dilimin bütünleşik kabulü 29.02 ticket’ında aynı proje üzerinden yürütülür.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [26.02 Verify the Animation Delivery Slice](../26-godot-clip/tickets/02-verify-the-animation-delivery-slice.md)

- [Phase Context](../../../workflow/2-mvp-2/29-godot-tileset/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Godot 4 Tileset Delivery](tickets/01-godot-4-tileset-delivery.md)
- [02 — Verify the Terrain Delivery Slice](tickets/02-verify-the-terrain-delivery-slice.md)
