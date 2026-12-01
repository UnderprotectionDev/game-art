# 77 — Trash

## Problem Statement

Yanlışlıkla silinen kütüphane öğesini geri almam gerekiyor.

## Solution

Silinen öğeler çöp kutusunda tutulur ve geri getirilebilir.

## User Stories

1. Oyun geliştiricisi olarak öğeyi çöp kutusunda bulmak istiyorum. Böylece silinen içeriği ayırt edebilirim.
2. Oyun geliştiricisi olarak öğeyi geri getirmek istiyorum. Böylece yeniden açılan projede kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Silme öğeyi geri getirilebilir duruma alır. Geri yüklenen öğe proje yeniden açıldığında erişilebilir kalır.

## Testing Decisions

Kütüphaneden bir öğeyi sil, çöp kutusundan geri getir ve projeyi yeniden aç.

- Kütüphaneden silinen öğe çöp kutusundan geri getirilir ve yeniden açılan projede erişilebilir olur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `assets` ve `library` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: SQLite/JSON şeması veya kayıt kodu değiştiğinde `ci.yml / migrations` çalışır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Saklama süresi politikası, onaylı revizyon geri dönüşü veya harici dosyaları silme kapsamı değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/77-trash/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Trash](tickets/01-trash.md)
