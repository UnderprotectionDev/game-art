# 81 — Job Dependencies

## Problem Statement

Karakter tamamlanmadan animasyon işi başlarsa gerekli girdi hazır olmayabilir.

## Solution

Bir iş, bağlı olduğu iş tamamlanınca başlar; örneğin karakter bitince animasyon başlar.

## User Stories

1. Oyun geliştiricisi olarak işleri birbirine bağlamak istiyorum. Böylece önkoşul sağlanana kadar bekletebilirim.
2. Oyun geliştiricisi olarak hazır adımı başlatmak istiyorum. Böylece tamamlanan işi tekrarlamadan ilerleyebilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Job Dependencies](tickets/01-job-dependencies.md)
