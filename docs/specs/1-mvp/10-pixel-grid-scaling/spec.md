# 10 — Pixel Grid Correction and Integer Scaling

## Problem Statement

Bulanık grid veya hatalı büyütme piksel çizimini oyunda bozuyor.

## Solution

Yerel araçlar pixel art görselini hedef piksel grid'ine oturtur ve tam sayı katlarıyla büyütür; bu işlemler AI işi açmaz.

## User Stories

1. Oyun geliştiricisi olarak hedef grid’i düzeltmek istiyorum. Böylece çizimi gerçek piksel hücrelerine oturtabilirim.
2. Oyun geliştiricisi olarak tam sayı katıyla büyütmek istiyorum. Böylece her pikselin rengini ve blok biçimini koruyabilirim.

## Implementation Decisions

Piksel işlemlerini Rust image/png ve ürüne özgü doğrulanmış algoritmalar yürütür. RGBA değerleri yerel çekirdekte korunur; sonuç dosyasını yeniden okuyarak test edilir. Editör etkileşimi Canvas 2D ve Pointer Events üzerinde, açık editörün durumu TanStack Store ile sahiplenilir.

### Correct the Pixel Grid

Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

Görsel hedef ölçüde tutarlı piksel bloklarına düzeltilir.

### Scale by an Integer Factor

Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.

### Uygulama kuralları

Özgün AI PNG ve hedef sprite ayrı tutulur. Önce varsa onaylı logical grid örneği, sonra görünür alanın X/Y pitch ve phase tahmini kullanılır; iki eksen ve blok tutarlılığı zayıfsa sonuç güvenilmez işaretlenir, kullanıcı grid ölçüsü/kaymasını düzeltir. Grid örnekleme sırasında görünür renkler alfa ağırlıklı değerlendirilir; grid uygunsa hücre merkezi/median, bozuk gride alan örnekleme adayı kullanılır. İsteğe bağlı palet ve alfa eşiği ile 16×16, 32×32, 64×64, 128×128 exact hedef hazırlanır; oran korunur, saydam padding veya açıkça seçilen kırpma gösterilir; anlamlı siluet kesiliyorsa otomatik onay yoktur. Tam sayı büyütme nearest ile RGBA bloklarını çoğaltır; HD’de grid/palet zorlanmaz. Aynı kaynak ve ayarlarla yerel tekrar deterministiktir.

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

### Local Tickets

- [01 — Correct the Pixel Grid](tickets/01-correct-the-pixel-grid.md)
- [02 — Scale by an Integer Factor](tickets/02-scale-by-an-integer-factor.md)
