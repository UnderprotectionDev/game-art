# 67 — Design Document

## Problem Statement

Oyunun görsel yönünü ve içerik ihtiyacını proje içinde sürümleriyle bulmam gerekiyor.

## Solution

Kullanıcı oyunun görsel yönünü ve içerik ihtiyaçlarını Design Document olarak yazar; doküman sürümleri korunur.

## User Stories

1. Oyun geliştiricisi olarak tasarım dokümanını kaydetmek istiyorum. Böylece görsel yönü yazılı tutabilirim.
2. Oyun geliştiricisi olarak sürümünü yeniden açmak istiyorum. Böylece kaydettiğim metne dönebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Doküman metni ve sürümü projeye kaydedilir.

## Testing Decisions

Ayşe’nin görsel yön tarifini kaydet, projeyi yeniden aç ve metni sürümüyle birlikte oku.

- Ayşe oyun fikrini ve görsel içerik gereksinimini proje dokümanına yazar; kaydettiği metin ve sürümü yeniden açılışta bulur.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `design_documents` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Design Document bir Asset Task List değildir; iş çıkarımı, hafıza kuralları ve canvas ilişkileri ayrı yeteneklerdir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/67-design-document/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Design Document](tickets/01-design-document.md)
