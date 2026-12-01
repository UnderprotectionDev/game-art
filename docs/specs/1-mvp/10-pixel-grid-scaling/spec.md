# 10 — Pixel Grid Correction and Integer Scaling

## Problem Statement

Bulanık grid veya hatalı büyütme piksel çizimini oyunda bozuyor.

## Solution

Yerel araçlar pixel art görselini hedef piksel grid'ine oturtur ve tam sayı katlarıyla büyütür; bu işlemler AI işi açmaz.

## User Stories

1. Oyun geliştiricisi olarak hedef grid’i düzeltmek istiyorum. Böylece çizimi gerçek piksel hücrelerine oturtabilirim.
2. Oyun geliştiricisi olarak tam sayı katıyla büyütmek istiyorum. Böylece her pikselin rengini ve blok biçimini koruyabilirim.

## Implementation Decisions

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Piksel işlemlerini Rust image/png ve ürüne özgü doğrulanmış algoritmalar yürütür. RGBA değerleri yerel çekirdekte korunur; sonuç dosyasını yeniden okuyarak test edilir. Editör etkileşimi Canvas 2D ve Pointer Events üzerinde, açık editörün durumu TanStack Store ile sahiplenilir.

### Correct the Pixel Grid

Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

Görsel hedef ölçüde tutarlı piksel bloklarına düzeltilir.

### Scale by an Integer Factor

Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.

## Testing Decisions

Kabul, aşağıdaki kullanıcı işlemlerinin gözlenebilir sonuçlarından değerlendirilir. Örnek girdiler ve beklenen sonuçlar fazın kabul senaryosundan alınır.

- 32×32 temizlenmiş sprite 64×64'e çıkarılır ve tekrar açılan PNG'de her kaynak pikselin aynı RGBA değerli 2×2 blok olduğu doğrulanır; grid ve ölçek işlemleri AI isteği oluşturmaz.

### Test Seams

- İyi test dışarıdan gözlenen davranışı sınar; iç yapıya veya çağrı sırasına bağlanmaz.
- Core testi: `editing` davranışı Rust entegrasyon testleriyle geçici proje klasöründe sınanır; çıkan PNG yeniden decode edilip RGBA değerleri karşılaştırılır.
- Sözleşme testi: fazın eklediği oRPC komutları, girdi/çıktı şemaları ve hata kodları aynı örneklerle TS ve Rust tarafında sınanır.
- Arayüz testi: ilgili renderer feature’ı sahte oRPC istemcisine karşı Vitest ve React Testing Library ile; yalnız kullanıcıya görünen durumlar, hata mesajları ve klavye kullanımı sınanır.
- CI: Piksel çekirdeği, dışa aktarma, canvas veya ilgili sözleşme değiştiğinde `ci.yml / pixel-regression` çalışır.
- Grid ve ölçek testleri için piksel konumları ve RGBA değerleri bilinen örnekler hazırlanır. Faz 08’in palet örneği uygun olduğunda yeniden kullanılabilir.

## Out of Scope

- Otomatik grid tespiti ve belirsizlik ölçütü örneklerle doğrulanacaktır. HD'ye bu dönüşümler kendiliğinden uygulanmaz.

## Further Notes

- [Phase Context](../../../workflow/1-mvp/10-pixel-grid-scaling/phase-context.md)
- [Product Requirements](../../../prd/1-mvp.md)
- MVP geliştirmesi ancak PRD 0 teknik geçiş ölçütlerinin tümü karşılandığında ve kullanım koşulları değerlendirmesi olumlu olduğunda başlar. Olumsuz veya belirsiz sonuçta MVP bekler ve B planı değerlendirilir. [Stage Decision](../../0-ai-access/01-ai-access-validation/tickets/06-record-the-mvp-go-or-no-go-decision.md)

### Local Tickets

- [01 — Correct the Pixel Grid](tickets/01-correct-the-pixel-grid.md)
- [02 — Scale by an Integer Factor](tickets/02-scale-by-an-integer-factor.md)
