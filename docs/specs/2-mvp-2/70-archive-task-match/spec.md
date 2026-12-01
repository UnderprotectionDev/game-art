# 70 — Fulfilling Asset Tasks from an Archive

## Problem Statement

Benzer adlı bir yürüyüş dosyası saldırı ihtiyacını yanlışlıkla kapatabilir.

## Solution

Benzer adlı klipler kaynak yollarıyla gösterilir ve oynatılır; yalnız kullanıcının onayladığı dosya ilgili ihtiyaca bağlanır. Eşleşmeyen saldırı gibi ihtiyaçlar açık kalır ve seçili yürüyüş tekrar üretilmez.

## User Stories

1. Oyun geliştiricisi olarak arşiv kliplerini oynatmak istiyorum. Böylece doğru yürüyüşü seçebilirim.
2. Oyun geliştiricisi olarak yalnız seçtiğim ihtiyacı karşılamak istiyorum. Böylece açık saldırı işini koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

İhtiyaç ancak kullanıcı oynatıp seçtiği dosyayı onaylayınca karşılanır. Benzer adlar kaynak yollarıyla ayrılır.

## Testing Decisions

Aynı adlı iki klipten birini yürüyüşe bağla ve açık saldırı ile AI iş kayıtlarını kontrol et.

- Aynı adlı iki yürüyüş klibi oynatılır; kullanıcı seçtiğinde yalnız goblin yürüyüş ihtiyacı karşılanır, saldırı açık kalır ve yeni yürüyüş AI işi oluşmaz.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `asset_tasks` ve `library` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- İsim benzerliği otomatik onay değildir; üretim işi ve ihtiyaç birbirinden ayrıdır. Arşiv kataloglama kendi feature'ıdır.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/70-archive-task-match/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Fulfilling Asset Tasks from an Archive](tickets/01-fulfilling-asset-tasks-from-an-archive.md)
