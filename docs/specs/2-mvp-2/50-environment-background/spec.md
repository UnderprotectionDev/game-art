# 50 — Environments and Backgrounds

## Problem Statement

Oyundaki çevreyi temsil edecek sahne çizimlerini seçmem gerekiyor.

## Solution

Orman, sahne, bina ve çevre illüstrasyonu gibi arka plan adayları üretilir.

## User Stories

1. Oyun geliştiricisi olarak arka plan adayları üretmek istiyorum. Böylece orman veya bina görünümünü deneyebilirim.
2. Oyun geliştiricisi olarak sahne adaylarını incelemek istiyorum. Böylece oyuna uygun çevreyi seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Çevre tarifi üretim girdisidir. Kullanıcı sahne için uygun arka planı adaylardan seçer.

## Testing Decisions

Orman tarifiyle arka plan üret ve seçilen görseli oyun sahnesi için incele.

- Orman/çevre tarifiyle oyun sahnesi için arka plan adayı üretilir ve uygun görsel olarak seçilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` ve `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Skybox, 3D veya AI harita üretimi kapsamında değildir; parallax katmanları ayrı işleme gerektirir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/50-environment-background/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Environments and Backgrounds](tickets/01-environments-and-backgrounds.md)
