# 71 — Project Canvas

## Problem Statement

Doküman, referans ve görseller arasındaki ilişkileri proje içinde bulmam gerekiyor.

## Solution

Kullanıcı referanslarını, notlarını ve görsellerini görsel bir çalışma alanında birbirine bağlar.

## User Stories

1. Oyun geliştiricisi olarak çalışma öğelerini canvas üzerinde bağlamak istiyorum. Böylece ilişkilerini görebilirim.
2. Oyun geliştiricisi olarak projeyi yeniden açmak istiyorum. Böylece bağlı içeriğe dönebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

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

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/71-project-canvas/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Project Canvas](tickets/01-project-canvas.md)
