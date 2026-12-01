# 89 — Sprite Atlas and JSON Export

## Problem Statement

Tek başına raster atlas karelerin zamanlamasını ve pivotunu aktarmıyor.

## Solution

Sprite atlas, kare/hücre konumları, pivot, hareket adı ve süre bilgilerini taşıyan JSON ile dışa aktarılır.

## User Stories

1. Oyun geliştiricisi olarak atlasla birlikte JSON almak istiyorum. Böylece kareleri konumlarına göre kullanabilirim.
2. Oyun geliştiricisi olarak hareket adı ve süreleri okumak istiyorum. Böylece klibi doğru yorumlayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Raster atlas ve JSON aynı görünür kare sırasına dayanır. JSON konum, pivot, hareket adı ve süreyi taşır.

## Testing Decisions

JSON’daki bölgelerle atlası açıp zamanlama ve pivotları onaylı klipten karşılaştır.

- Onaylı klip atlas ve JSON olarak açıldığında kare yerleri, hareket isimleri, pivot ve zamanlama görünür karelerle eşleşir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Raster sheet oluşturma ve Godot SpriteFrames teslimi ayrı yeteneklerdir; JSON klip verisini açıklar.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/89-atlas-json/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Sprite Atlas and JSON Export](tickets/01-sprite-atlas-and-json-export.md)
