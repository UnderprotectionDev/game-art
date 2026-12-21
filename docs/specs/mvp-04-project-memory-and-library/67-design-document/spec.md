# 67 — Design Document

## Problem Statement

Oyunun görsel yönünü ve içerik ihtiyacını proje içinde sürümleriyle bulmam gerekiyor.

## Solution

Kullanıcı oyunun görsel yönünü ve içerik ihtiyaçlarını Design Document olarak yazar; doküman sürümleri korunur.

## User Stories

1. Oyun geliştiricisi olarak tasarım dokümanını kaydetmek istiyorum. Böylece görsel yönü yazılı tutabilirim.
2. Oyun geliştiricisi olarak sürümünü yeniden açmak istiyorum. Böylece kaydettiğim metne dönebilirim.

## Implementation Decisions

Bu yetenek MVP 4 kapsamındadır.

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

- [Product Requirements](../../../prd/mvp-04-project-memory-and-library.md)
- [MVP 3 paket kabulü (66.02)](../../mvp-03-art-production-and-editing/66-quality-control/tickets/02-verify-art-production-and-editing.md) olumlu sonuçlandığında MVP 4 çalışması başlar.

### Local Tickets

- [01 — Design Document](tickets/01-design-document.md)
