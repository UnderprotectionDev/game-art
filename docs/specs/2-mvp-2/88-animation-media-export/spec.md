# 88 — Animation Media Export

## Problem Statement

Döngünün animasyon teslim dosyasında nasıl oynadığını sınamam gerekiyor.

## Solution

Kullanıcı animasyonu GIF, WebP veya video olarak dışa aktarır ve döngüyü teslim dosyasında oynatır.

## User Stories

1. Oyun geliştiricisi olarak klibi GIF, WebP veya video almak istiyorum. Böylece hareketi oyun dışında kullanabilirim.
2. Oyun geliştiricisi olarak teslimi oynatmak istiyorum. Böylece görünür kare sırasını ve süreyi karşılaştırabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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
- MVP 2 medya özelliği eklendiğinde ilgili değişikliklerde `ci.yml / media-integration` çalışır. Sabit FFmpeg ve ffprobe derlemesiyle örnek medyanın kare sayısı ve süresi doğrulanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Mevcut hareketin medya formatına dönüşümüdür; yeniden AI video üretimi, Lottie ya da PNG kare dizisi bu fazda değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/88-animation-media-export/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Animation Media Export](tickets/01-animation-media-export.md)
