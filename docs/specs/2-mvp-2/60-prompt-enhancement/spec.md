# 60 — Prompt Enhancement and Unwanted Elements

## Problem Statement

Bir tarifte istenmeyen öğelerin üretim isteğine nasıl taşındığını bilmem gerekiyor.

## Solution

Tarif zenginleştirilir ve "kask olmasın" gibi istenmeyen öğeler GameArtCraft tarafından prompta dönüştürülerek uygulanır.

## User Stories

1. Oyun geliştiricisi olarak tarifimi iyileştirmek istiyorum. Böylece istediğim görünümü daha açık anlatabilirim.
2. Oyun geliştiricisi olarak istenmeyen öğeyi belirtmek istiyorum. Böylece kask istemediğimi gönderilen tarife katabilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

İstenmeyen öğe tarifi GameArtCraft tarafından gönderilecek prompta katılır. Ayrı negatif prompt parametresi kullanılmaz.

### Decide How Unwanted Elements Become Prompt Text

İstenmeyen öğelerin prompta dönüşümü açık karardır (GEN-024). 60.02 bunu karara bağlar; 60.01 bu karara bağlıdır.

## Testing Decisions

Kask istenmeyen bir üretimde gerçekten gönderilen promptu incele.

- Kullanıcının tarifi iyileştirilir ve kask olmasın isteği gerçek gönderilen promptta uygulanır; ayrı negatif prompt parametresi kullanılmaz.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Dönüşüm algoritması açık karardır. Seed, model seçimi veya sağlayıcı eklentisi eklenmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/60-prompt-enhancement/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Prompt Enhancement and Unwanted Elements](tickets/01-prompt-enhancement-and-unwanted-elements.md)
- [02 — Decide How Unwanted Elements Become Prompt Text](tickets/02-decide-how-unwanted-elements-become-prompt-text.md)
