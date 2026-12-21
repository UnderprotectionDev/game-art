# 77 — Trash

## Problem Statement

Yanlışlıkla silinen kütüphane öğesini geri almam gerekiyor.

## Solution

Silinen öğeler çöp kutusunda tutulur ve geri getirilebilir.

## User Stories

1. Oyun geliştiricisi olarak öğeyi çöp kutusunda bulmak istiyorum. Böylece silinen içeriği ayırt edebilirim.
2. Oyun geliştiricisi olarak öğeyi geri getirmek istiyorum. Böylece yeniden açılan projede kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Trash](tickets/01-trash.md)
