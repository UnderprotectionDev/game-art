# 49 — Concept Art and Key Art

## Problem Statement

Oyunun temasını üretime geçmeden görsel olarak değerlendirmem gerekiyor.

## Solution

Oyun dünyasının görsel yönünü, temasını ve fikirlerini anlatan konsept ve key art adayları üretilir.

## User Stories

1. Oyun geliştiricisi olarak konsept adayları üretmek istiyorum. Böylece dünyanın görsel yönünü karşılaştırabilirim.
2. Oyun geliştiricisi olarak key art adayı seçmek istiyorum. Böylece oyunun temasını anlatabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Konsept ve key art çıktıları tarif edilen dünya için değerlendirilebilir adaylardır.

## Testing Decisions

Oyunun temasını tarif et ve elde edilen adayların görsel yönünü değerlendir.

- Oyun fikri ve tema doğrultusunda konsept veya key art adayı üretilir ve proje görsel yönüne uygunluğu kullanıcı tarafından değerlendirilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- 2D oyun görselleri kapsamındadır; trailer, reklam veya oyun fikri üretimi vaat edilmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/49-concept-key-art/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Concept Art and Key Art](tickets/01-concept-art-and-key-art.md)
