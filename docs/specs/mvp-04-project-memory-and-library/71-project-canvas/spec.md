# 71 — Project Canvas

## Problem Statement

Doküman, referans ve görseller arasındaki ilişkileri proje içinde bulmam gerekiyor.

## Solution

Kullanıcı referanslarını, notlarını ve görsellerini görsel bir çalışma alanında birbirine bağlar.

## User Stories

1. Oyun geliştiricisi olarak çalışma öğelerini canvas üzerinde bağlamak istiyorum. Böylece ilişkilerini görebilirim.
2. Oyun geliştiricisi olarak projeyi yeniden açmak istiyorum. Böylece bağlı içeriğe dönebilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

İlişkili düğümlerin gösterimi için kabul edilen React Flow teknik yönü kullanılır; ayrı ekran veya route yerleşimi henüz kararlaştırılmamıştır.

React Flow proje öğeleri arasındaki ilişkileri gösterir. İlişkiler projeyle saklanır.

## Testing Decisions

Canvas’ta doküman, referans, görsel ve ihtiyacı bağlayıp projeyi yeniden aç.

- Kullanıcı proje dokümanı, referans, görsel ve ihtiyaçları birbirine bağlar; yeniden açıldığında ilişkili çalışma öğeleri erişilebilir olur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `project_canvas` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Project Canvas bir Recipe veya düğüm tabanlı iş yürütme editörü değildir; yorum, ortak çalışma ve hazır tema şablonu kapsam dışıdır.

## Further Notes

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Project Canvas](tickets/01-project-canvas.md)
