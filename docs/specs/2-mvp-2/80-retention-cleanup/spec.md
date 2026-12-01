# 80 — Retention and Cleanup

## Problem Statement

Geçici dosyalar birikirken hangi kaynakların korunacağı açık olmalı.

## Solution

Kullanıcı aday ve geçici dosyaların ne kadar saklanacağını ayarlar.

## User Stories

1. Oyun geliştiricisi olarak saklama süresini seçmek istiyorum. Böylece geçici dosyaları temizleyebilirim.
2. Oyun geliştiricisi olarak temizlikten sonra teslimi açmak istiyorum. Böylece kalıcı içeriğimin korunduğunu doğrulayabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Temizlik aday ve geçici dosyalarda saklama süresini kullanır. Korunan kaynaklar, onaylı sürümler ve geçerli teslimler kapsam dışında tutulur.

## Testing Decisions

Süreye göre temizliğin ardından korunan örneklerin her birini yeniden aç.

- Kullanıcı aday ve geçici dosyalar için saklama süresini ayarlar, temizlik sonrasında onaylı revizyonlar, korunması gereken kaynaklar ve geçerli teslimler erişilebilir kalır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `library` ve kalıcılık sınırları davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Kabul edilmiş kalıcı içerikleri süre doldu diye silme veya bulut yedekleme yoktur; çöp kutusundan geri getirme ayrı yaşam döngüsüdür.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/80-retention-cleanup/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Retention and Cleanup](tickets/01-retention-and-cleanup.md)
