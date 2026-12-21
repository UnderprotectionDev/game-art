# 70 — Fulfilling Asset Tasks from an Archive

## Problem Statement

Benzer adlı bir yürüyüş dosyası saldırı ihtiyacını yanlışlıkla kapatabilir.

## Solution

Benzer adlı klipler kaynak yollarıyla gösterilir ve oynatılır; yalnız kullanıcının onayladığı dosya ilgili ihtiyaca bağlanır. Eşleşmeyen saldırı gibi ihtiyaçlar açık kalır ve seçili yürüyüş tekrar üretilmez.

## User Stories

1. Oyun geliştiricisi olarak arşiv kliplerini oynatmak istiyorum. Böylece doğru yürüyüşü seçebilirim.
2. Oyun geliştiricisi olarak yalnız seçtiğim ihtiyacı karşılamak istiyorum. Böylece açık saldırı işini koruyabilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Fulfilling Asset Tasks from an Archive](tickets/01-fulfilling-asset-tasks-from-an-archive.md)
