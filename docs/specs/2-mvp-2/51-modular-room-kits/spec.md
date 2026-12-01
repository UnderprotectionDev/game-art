# 51 — Modular Room and Building Kits

## Problem Statement

Oda parçaları ayrı kullanıldığında aynı yapıya ait görünmeli.

## Solution

Birlikte kullanılabilecek ayrılabilir oda ve yapı parçaları tutarlı bir set olarak üretilir.

## User Stories

1. Oyun geliştiricisi olarak modüler yapı seti üretmek istiyorum. Böylece parçaları birlikte kullanabilirim.
2. Oyun geliştiricisi olarak parçaları ayrı incelemek istiyorum. Böylece yeniden kullanılabilir bileşenleri seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Set birlikte değerlendirilen, ayrı kullanılabilen yapı parçaları içerir.

## Testing Decisions

Örnek odanın parçalarını ayrı aç ve birlikte kullanıldığında görsel uyumu incele.

- Oda veya bina için birlikte kullanılabilir ayrılabilir parçalar üretilir ve set olarak uyumları değerlendirilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` ve `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Elle harita çizimi ya da 3D bina modeli oluşturulmaz.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/51-modular-room-kits/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Modular Room and Building Kits](tickets/01-modular-room-and-building-kits.md)
