# 86 — Resuming a Recipe Run

## Problem Statement

Paketleme hatası hazır karelerin yeniden üretilmesine yol açmamalı.

## Solution

Yeniden açılışta yalnız geçerli ara çıktılar kullanılır, değişen veya kayıp girdilerin etkilediği adımlar yeniden çalışır. Geçerli karelerden paketlemeye devam ederken yeni AI işi açılmaz. Önceki teslimler korunur; ayrı istekler arası genel tekrar önleme kapsam dışıdır.

## User Stories

1. Oyun geliştiricisi olarak geçerli ara çıktıdan sürdürmek istiyorum. Böylece yeni AI işi açmadan teslim alabilirim.
2. Oyun geliştiricisi olarak değişen girdinin etkisini görmek istiyorum. Böylece yalnız geçersiz adımları yeniden çalıştırabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Recipe Run içindeki geçerli ara dosyalar yeniden kullanılır. Girdi değişikliği yalnız etkilenen adımları geçersiz kılar.

### Uygulama kuralları

Tamamlanmış adımın kaydedilmiş artifact SHA’sı, girdileri ve işleme sürümü eşleştiğinde aynı artifact tekrar kullanılır, AI çağrısı yok. Belirsiz turn veya bozuk/eksik artifact açık durum ve kullanıcı kararı ister; sessizce yeniden üretilmez. Yeni varyant yeni Generation Job, yerel tarif tekrarı ayrı işlem.

## Testing Decisions

Paketleme hatasından sonra projeyi yeniden aç ve başarılı teslimi önceki dosya ve AI günlüğüyle karşılaştır.

- Goblin kareleri hazırken paketleme hatası oluşturulur; yeniden açılışta sadece paketleme çalışıp ayrı goblin_attack.png teslimi oluşur. Değişen referans, palet veya eksik ara dosya etkilediği adımları geçersiz kılar.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `recipes` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: İş motoru, SQLite, sağlayıcı adaptörü veya native köprü değiştiğinde `ci.yml / job-recovery` çalışır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Aynı Recipe Run içindeki geçerli çıktı kullanımıdır; istekler arası genel tekilleştirme, otomatik yeni varyant veya eski teslim üzerine yazma yoktur.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/86-recipe-resume/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Resuming a Recipe Run](tickets/01-resuming-a-recipe-run.md)
