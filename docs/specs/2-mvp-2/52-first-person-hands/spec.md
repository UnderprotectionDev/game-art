# 52 — First-Person Hands and Held Items

## Problem Statement

El ve elde taşınan eşyanın oyuncunun bakış açısından uyumlu görünmesi gerekiyor.

## Solution

Oyuncunun bakış açısından görülen el ve eldeki ekipman için görseller üretilir.

## User Stories

1. Oyun geliştiricisi olarak birinci şahıs el görseli üretmek istiyorum. Böylece oyuncunun gördüğü pozu hazırlayabilirim.
2. Oyun geliştiricisi olarak tutulan nesneyi değerlendirmek istiyorum. Böylece ekipmanın görünümünü seçebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Birinci şahıs görüşü ile eldeki nesne aynı 2D adayın bileşenleridir.

## Testing Decisions

Adayda el ile nesnenin oyuncunun görüş açısından birlikte göründüğünü incele.

- Birinci şahıs el ve tutulan nesnenin göründüğü 2D görsel üretilip onaylanabilir aday olarak incelenir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` ve `characters` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Model/iskelet üretimi, oyun mekaniği veya 3D silah modeli bu yetenek değildir.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/52-first-person-hands/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — First-Person Hands and Held Items](tickets/01-first-person-hands-and-held-items.md)
