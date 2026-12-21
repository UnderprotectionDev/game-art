# 89 — Sprite Atlas and JSON Export

## Problem Statement

Tek başına raster atlas karelerin zamanlamasını ve pivotunu aktarmıyor.

## Solution

Sprite atlas, kare/hücre konumları, pivot, hareket adı ve süre bilgilerini taşıyan JSON ile dışa aktarılır.

## User Stories

1. Oyun geliştiricisi olarak atlasla birlikte JSON almak istiyorum. Böylece kareleri konumlarına göre kullanabilirim.
2. Oyun geliştiricisi olarak hareket adı ve süreleri okumak istiyorum. Böylece klibi doğru yorumlayabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Sprite Atlas and JSON Export](tickets/01-sprite-atlas-and-json-export.md)
