# Piksel Grid Düzeltme ve Tam Sayı Ölçekleme

Yerel araçlar pixel art görselini hedef piksel grid'ine oturtur ve tam sayı katlarıyla büyütür; bu işlemler AI işi açmaz.

Piksel işlemlerini Rust image/png ve ürüne özgü doğrulanmış algoritmalar yürütür. RGBA değerleri yerel çekirdekte korunur; sonuç dosyasını yeniden okuyarak test edilir. Editör etkileşimi Canvas 2D ve Pointer Events üzerinde, açık editörün durumu TanStack Store ile sahiplenilir.

## Alt Fazlar

### Piksel Grid Düzeltme

Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

Görsel hedef ölçüde tutarlı piksel bloklarına düzeltilir.

### Tam Sayı Ölçekleme

Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.

## Uygulama kuralları

Özgün AI PNG ve hedef sprite ayrı tutulur. Önce varsa onaylı logical grid örneği, sonra görünür alanın X/Y pitch ve phase tahmini kullanılır; iki eksen ve blok tutarlılığı zayıfsa sonuç güvenilmez işaretlenir, kullanıcı grid ölçüsü/kaymasını düzeltir. Grid örnekleme sırasında görünür renkler alfa ağırlıklı değerlendirilir; grid uygunsa hücre merkezi/median, bozuk gride alan örnekleme adayı kullanılır. İsteğe bağlı palet ve alfa eşiği ile 16×16, 32×32, 64×64, 128×128 exact hedef hazırlanır; oran korunur, saydam padding veya açıkça seçilen kırpma gösterilir; anlamlı siluet kesiliyorsa otomatik onay yoktur. Tam sayı büyütme nearest ile RGBA bloklarını çoğaltır; HD’de grid/palet zorlanmaz. Aynı kaynak ve ayarlarla yerel tekrar deterministiktir.

## Tamamlanma Ölçütleri

- 32×32 temizlenmiş sprite 64×64'e çıkarılır ve tekrar açılan PNG'de her kaynak pikselin aynı RGBA değerli 2×2 blok olduğu doğrulanır; grid ve ölçek işlemleri AI isteği oluşturmaz.

## Kapsam Sınırları

- Otomatik grid tespiti ve belirsizlik ölçütü örneklerle doğrulanacaktır. HD'ye bu dönüşümler kendiliğinden uygulanmaz.
