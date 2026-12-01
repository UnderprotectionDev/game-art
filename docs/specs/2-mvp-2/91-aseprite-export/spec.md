# 91 — Aseprite Delivery

## Problem Statement

Birden fazla hareketi düzenlenebilir tek dosyada teslim etmem gerekiyor.

## Solution

Birden çok klip tek Aseprite dosyasında adlandırılmış kare aralıkları ve süreleriyle teslim edilir.

## User Stories

1. Oyun geliştiricisi olarak walk ve attack etiketlerini açmak istiyorum. Böylece ilgili kare aralıklarına erişebilirim.
2. Oyun geliştiricisi olarak Aseprite’ta bir kareyi düzenlemek istiyorum. Böylece teslimin kullanılabilir olduğunu görebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Tek Aseprite dosyası adlandırılmış kare aralıklarını ve süreleri taşır. Yazıcı gerçek uygulamada doğrulanır.

### Decide the Aseprite Writer

Aseprite yazıcısı açık karardır. 91.02 yazıcıyı seçer; 91.01 bu karara bağlıdır.

## Testing Decisions

Aseprite’ta walk ve attack aralıklarını aç, bir saldırı karesini düzenle ve kaydet.

- Gerçek Aseprite uygulamasında tek dosyada walk ve attack etiketleri doğru kare aralıklarını açar; süreler eşleşir ve bir saldırı karesi elle düzenlenip kaydedilebilir.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `exports` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Manuel kanıt: çıktının gerçek Aseprite’ta açılması. Sonuç ekran görüntüsü ve kısa notla yazılı olarak saklanır.
- Manuel kanıt (karar): fazın karar ticket’ındaki örnek girdiler, karşılaştırma çıktıları ve yazılı karar saklanır; sonraki ticket’lar bu örnekleri test fixture’ı olarak kullanır.
- Önceki altyapı: Faz 04’ün proje klasörü fixture’ları.

## Out of Scope

- Aseprite yazıcısı gerçek dosyayla doğrulanır. Harici editör entegrasyonu veya içe aktarma kapsamı eklenmez.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/91-aseprite-export/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Aseprite Delivery](tickets/01-aseprite-delivery.md)
- [02 — Decide the Aseprite Writer](tickets/02-decide-the-aseprite-writer.md)
