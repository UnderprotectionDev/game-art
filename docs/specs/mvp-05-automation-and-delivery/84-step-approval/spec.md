# 84 — Intermediate Step Approval

## Problem Statement

Ara sonuç hatalıyken bağlı üretimlerin başlaması kota ve zaman kaybettiriyor.

## Solution

Çok adımlı akış ara karar noktasında durur; kullanıcı sonucu inceleyip reddettiğinde sadece ilgili adım yeniden denenebilir, onay verene dek bağlı adımlar gönderilmez.

## User Stories

1. Oyun geliştiricisi olarak akışı incelemede durdurmak istiyorum. Böylece ara sonucu değerlendirebilirim.
2. Oyun geliştiricisi olarak reddedilen adımı yenilemek istiyorum. Böylece onaydan sonra bağlı işleri başlatabilirim.

## Implementation Decisions

Bu yetenek MVP 5 kapsamındadır.

Karar bir ara adımın sonucuna uygulanır. Ret yalnız o adımı yeniden açar. Onay beklerken bağlı iş gönderilmez.

## Testing Decisions

Ara adımı önce reddet, sonra onayla ve iş günlüğündeki gönderim sırasını incele.

- Ara sonuç reddedildiğinde yalnız ilgili adım yeniden denenir; kullanıcı onay verince bekleyen bağımlı işler devam eder. İş kayıtlarında onaydan önce gönderim olmadığı görülür.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `recipes` ve `jobs` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Ara adım onayı, bütün planın baştan onayı değildir. Toplu ilk örneğin pakete tek kez girme kuralı batch davranışına aittir.

## Further Notes

- [Product Requirements](../../../prd/mvp-05-automation-and-delivery.md)
- [MVP 4 paket kabulü (80.02)](../../mvp-04-project-memory-and-library/80-retention-cleanup/tickets/02-verify-project-memory-and-library.md) olumlu sonuçlandığında MVP 5 çalışması başlar.

### Local Tickets

- [01 — Intermediate Step Approval](tickets/01-intermediate-step-approval.md)
