# Piksel Grid Düzeltme ve Tam Sayı Ölçekleme

Yerel araçlar pixel art görselini hedef piksel grid'ine oturtur ve tam sayı katlarıyla büyütür; bu işlemler AI işi açmaz.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

Piksel işlemlerini Rust image/png ve ürüne özgü doğrulanmış algoritmalar yürütür. RGBA değerleri yerel çekirdekte korunur; sonuç dosyasını yeniden okuyarak test edilir. Editör etkileşimi Canvas 2D ve Pointer Events üzerinde, açık editörün durumu TanStack Store ile sahiplenilir.

## Alt Fazlar

### Piksel Grid Düzeltme

Kaynağın üretim çözünürlüğü ile istenen Target Size ayrıdır. Yerel grid düzeltmesi hedef ölçü için yeniden uygulanabilir.

Görsel hedef ölçüde tutarlı piksel bloklarına düzeltilir.

### Tam Sayı Ölçekleme

Tam sayı büyütme yeni detay üretmez; her kaynak pikselin rengi ve alpha değeri çoğaltılır, ölçeklenmiş yerel PNG yeniden okunarak ölçüsü ve RGBA blokları doğrulanır. Aynı kontrol PNG dışa aktarımı hazır olduğunda teslim dosyasında tekrarlanır.

32×32 sprite 64×64'e büyütüldüğünde her kaynak piksel aynı renk ve saydamlıkta 2×2 blok olur.

## Tamamlanma Ölçütleri

- 32×32 temizlenmiş sprite 64×64'e çıkarılır ve tekrar açılan PNG'de her kaynak pikselin aynı RGBA değerli 2×2 blok olduğu doğrulanır; grid ve ölçek işlemleri AI isteği oluşturmaz.

## Kapsam Sınırları

- Otomatik grid tespiti ve belirsizlik ölçütü örneklerle doğrulanacaktır. HD'ye bu dönüşümler kendiliğinden uygulanmaz.
