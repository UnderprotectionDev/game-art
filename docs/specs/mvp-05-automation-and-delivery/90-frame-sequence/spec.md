# 90 — PNG Frame Sequence Export

## Problem Statement

Bazı teslimlerde görünür karelere ayrı dosyalar olarak ihtiyaç duyuyorum.

## Solution

Onaylı klibin görünür kareleri oynatma sırasına göre ayrı PNG dosyaları olarak teslim edilir.

## User Stories

1. Oyun geliştiricisi olarak sıralı PNG dizisi almak istiyorum. Böylece klibi kare kare kullanabilirim.
2. Oyun geliştiricisi olarak hizayı ve saydamlığı incelemek istiyorum. Böylece gizli karelerin dışarıda kaldığını doğrulayabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

Her görünür kare oynatma sırasıyla ayrı bir PNG’ye yazılır. Hizalama ve saydamlık korunur.

## Testing Decisions

Diziyi sırayla açıp seçilmiş karelerle karşılaştır ve gizli karelerin yer almadığını doğrula.

- Onaylı klibin görünür kareleri sıralı PNG dosyaları olarak açılır; sıra, hizalama ve saydamlık korunur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Tek JSON atlas veya video yerine ayrı dosyalar üretir; gizli kareler teslim edilmez.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — PNG Frame Sequence Export](tickets/01-png-frame-sequence-export.md)
