# 44 — Image Generation from Sketches

## Problem Statement

Kâğıttaki fikri oyunun görsel stilinde sınamam gerekiyor.

## Solution

Kullanıcı kâğıt eskizinden proje stiline uygun aday üretir.

## User Stories

1. Oyun geliştiricisi olarak eskizi girdi vermek istiyorum. Böylece çizimden aday üretebilirim.
2. Oyun geliştiricisi olarak proje stilini kullanmak istiyorum. Böylece adayın oyunla uyumunu değerlendirebilirim.

## Implementation Decisions

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

Kâğıt eskizi görsel referans, proje stili ise üretim bağlamıdır. Çıktı aday olarak incelenir.

## Testing Decisions

Eskizden üretilen köylüyü kaynak çizim ve seçilen stil ile karşılaştır.

- Kullanıcı kâğıt eskizini referans verip uygun proje stilinde köylü görseli üretir ve sonucu aday olarak inceler.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `references` ve `generation` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; sağlayıcı yerine sahte sağlayıcı kullanılır ve aldığı istek sayısı doğrulanır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- Önceki altyapı: Faz 05’in sahte sağlayıcısı.

## Out of Scope

- Eskiz çizim editörü değildir; kaynak çizim korunur, tasarım veya grafik üretimi AI erişimine bağlıdır.

## Further Notes

Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [Phase Context](../../../workflow/2-mvp-2/44-sketch-generation/phase-context.md)
- [Product Requirements](../../../prd/2-mvp-2.md)
- MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Stage Decision](../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

### Local Tickets

- [01 — Image Generation from Sketches](tickets/01-image-generation-from-sketches.md)
