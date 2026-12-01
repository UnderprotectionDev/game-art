# 48 — Video to Sprite Sheet Conversion

## Problem Statement

Kendi çektiğim videoyu oyunun kullanacağı karelere çevirmem gerekiyor.

## Solution

Kullanıcının kendi çektiği video animasyon karelerine ve sprite sheet'e dönüştürülür.

## User Stories

1. Oyun geliştiricisi olarak videodan kare almak istiyorum. Böylece hareketi oyuna hazırlayabilirim.
2. Oyun geliştiricisi olarak sprite sheet oluşturmak istiyorum. Böylece kareleri tek raster çıktıda kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kaynak videonun kareleri FFmpeg ile çözülür. Süre ve kare bilgisi ffprobe ile okunur. İki araç yönetilen alt süreçler olarak bu ilk video dönüşümünde sınanır.

Kaynak medya ffprobe ile incelenir ve FFmpeg ile karelere çözülür. Seçilen sıra sheet’e taşınır.

## Testing Decisions

Kullanıcının videosundan seçilen kareleri teslim sheet’inin hücreleriyle karşılaştır.

- Kullanıcının videosundan kareler çıkarılıp seçili sırada tek sheet hazırlanır; kullanıcı sonucu görsel olarak kontrol eder.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `animations` (FFmpeg/ffprobe alt süreçleri) davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- MVP 2 medya özelliği eklendiğinde ilgili değişikliklerde `ci.yml / media-integration` çalışır. Sabit FFmpeg ve ffprobe derlemesiyle örnek medyanın kare sayısı ve süresi doğrulanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Video üretimi veya videodan özel hareket aktarımı değildir, kaynak medya dönüşümüdür.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/48-video-to-sheet/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Video to Sprite Sheet Conversion](tickets/01-video-to-sprite-sheet-conversion.md)
