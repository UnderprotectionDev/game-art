# 84 — Intermediate Step Approval

## Problem Statement

Ara sonuç hatalıyken bağlı üretimlerin başlaması kota ve zaman kaybettiriyor.

## Solution

Çok adımlı akış ara karar noktasında durur; kullanıcı sonucu inceleyip reddettiğinde sadece ilgili adım yeniden denenebilir, onay verene dek bağlı adımlar gönderilmez.

## User Stories

1. Oyun geliştiricisi olarak akışı incelemede durdurmak istiyorum. Böylece ara sonucu değerlendirebilirim.
2. Oyun geliştiricisi olarak reddedilen adımı yenilemek istiyorum. Böylece onaydan sonra bağlı işleri başlatabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/84-step-approval/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Intermediate Step Approval](tickets/01-intermediate-step-approval.md)
