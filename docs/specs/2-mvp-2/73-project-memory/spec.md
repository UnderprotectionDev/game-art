# 73 — Project Memory and Rules

## Problem Statement

Projedeki ortak çizim kurallarını her işte baştan yazmam gerekiyor.

## Solution

Proje, "karakterler 3/4 açıdan çizilir" gibi kuralları ilgili üretimlerde kullanılmak üzere hatırlar.

## User Stories

1. Oyun geliştiricisi olarak kamera kuralını kaydetmek istiyorum. Böylece yeniden açtığımda bulabilirim.
2. Oyun geliştiricisi olarak ilgili kuralı seçmek istiyorum. Böylece üretim için kullanabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/73-project-memory/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Project Memory and Rules](tickets/01-project-memory-and-rules.md)
