# 88 — Animation Media Export

## Problem Statement

Döngünün animasyon teslim dosyasında nasıl oynadığını sınamam gerekiyor.

## Solution

Kullanıcı animasyonu GIF, WebP veya video olarak dışa aktarır ve döngüyü teslim dosyasında oynatır.

## User Stories

1. Oyun geliştiricisi olarak klibi GIF, WebP veya video almak istiyorum. Böylece hareketi oyun dışında kullanabilirim.
2. Oyun geliştiricisi olarak teslimi oynatmak istiyorum. Böylece görünür kare sırasını ve süreyi karşılaştırabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

Videodan sprite sheet hazırlarken kullanılan FFmpeg ve ffprobe alt süreçleri, burada medya çıktısını yazmak ve süreleri denetlemek için kullanılır. Dışa aktarımı Rust çekirdeği yönetir.

Rust çekirdeği, yönetilen FFmpeg ve ffprobe süreçleriyle görünür kareleri ve süreleri medya dosyasına taşır.

## Testing Decisions

GIF, WebP ve video teslimlerinin her birini oynatıp onaylı kliple karşılaştır.

- Onaylı örnek Animation Clip GIF, WebP ve video olarak alınır; teslim edilen dosyayla döngü ve görünür kare sırası karşılaştırılır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` (FFmpeg alt süreci) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- MVP 5 medya özelliği eklendiğinde ilgili değişikliklerde `ci.yml / media-integration` çalışır. Sabit FFmpeg ve ffprobe derlemesiyle örnek medyanın kare sayısı ve süresi doğrulanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Mevcut hareketin medya formatına dönüşümüdür; yeniden AI video üretimi, Lottie ya da PNG kare dizisi bu fazda değildir.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Animation Media Export](tickets/01-animation-media-export.md)
