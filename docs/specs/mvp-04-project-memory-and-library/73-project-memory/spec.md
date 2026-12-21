# 73 — Project Memory and Rules

## Problem Statement

Projedeki ortak çizim kurallarını her işte baştan yazmam gerekiyor.

## Solution

Proje, "karakterler 3/4 açıdan çizilir" gibi kuralları ilgili üretimlerde kullanılmak üzere hatırlar.

## User Stories

1. Oyun geliştiricisi olarak kamera kuralını kaydetmek istiyorum. Böylece yeniden açtığımda bulabilirim.
2. Oyun geliştiricisi olarak ilgili kuralı seçmek istiyorum. Böylece üretim için kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

Kurallar projede kalıcıdır. İlgili üretim için seçilebilir durumda tutulur.

## Testing Decisions

3/4 açı kuralını kaydet ve yeniden açılıştan sonra seçimde bul.

- Karakterler 3/4 açıdan çizilir kuralı kaydedilir ve sonraki ilgili iş için seçilebilir. Kural proje yeniden açıldığında erişilebilir kalır.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `project_memory` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Hafıza her notu otomatik prompta katmaz; işe gönderilecek bağlam ve sürüm seçimi ayrı feature'dır.

## Further Notes

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Project Memory and Rules](tickets/01-project-memory-and-rules.md)
