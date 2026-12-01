# 81 — Job Dependencies

## Problem Statement

Karakter tamamlanmadan animasyon işi başlarsa gerekli girdi hazır olmayabilir.

## Solution

Bir iş, bağlı olduğu iş tamamlanınca başlar; örneğin karakter bitince animasyon başlar.

## User Stories

1. Oyun geliştiricisi olarak işleri birbirine bağlamak istiyorum. Böylece önkoşul sağlanana kadar bekletebilirim.
2. Oyun geliştiricisi olarak hazır adımı başlatmak istiyorum. Böylece tamamlanan işi tekrarlamadan ilerleyebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Bağlı iş ancak önkoşul tamamlandığında gönderilebilir. Tamamlanan işin çıktısı yeniden kullanılır.

## Testing Decisions

Karakter işi sürerken ve bittiğinde animasyon işinin durumunu ve istek sayısını kontrol et.

- Karakter üretimi devam ederken animasyon işi bekler; bağlı önkoşul tamamlanınca ilgili adım başlayabilir ve işi tekrar açmaz.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `jobs` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Yalnız kabul edilmiş Recipe/iş bağımlılıklarıdır; bağımsız genel plan onay sistemi veya teslim takvimi değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/81-job-dependencies/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Job Dependencies](tickets/01-job-dependencies.md)
