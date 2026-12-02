# Hedef Ölçüde Aday Karşılaştırması

Pixel art adayları onaydan önce özgün görselin yanında otomatik grid düzeltmeli hedef ölçü hâliyle karşılaştırılır; belirsiz tespit işaretlenir ve elle ayarlanır.

## Alt Fazlar

### Hedef Ölçü Önizlemesi

Dört adayın büyük özgün görseli yanında hedef ölçüdeki otomatik düzeltme gösterilir. Kılıç ucu gibi ayrıntılar seçime esas olur.

Her aday özgün, hedef ölçülü 1:1 ve büyütülmüş hâliyle yeni AI işi açmadan gösterilir.

### Belirsiz Grid'i Elle Ayarlama

Belirsiz adayda piksel ölçüsü ve kayma elle değiştirilir; sadece ilgili adayın yerel önizlemesi yenilenir ve diğerleri korunur.

Grid belirsiz aday işaretlenir ve kullanıcı o adayın piksel ölçüsü ile kaymasını değiştirince önizleme yenilenir.

## Uygulama kuralları

Her aday özgün Source yanında, seçilen 16/32/64/128 px hedefinde hazırlanıp 1:1 ve gerektiğinde nearest büyütülmüş önizleme ile gösterilir. Grid pitch/phase, palet, alfa ve ölçü denetlenir; yanlış grid veya siluet belirsizliğinde manuel düzeltilir. Özgün kaynak yeniden kullanılabilir, önizleme değişikliği yeni AI işine dönüşmez. Aday seçimi hedef oyundaki okunabilirlikten yapılır; native quality seçimi veya otomatik estetik skor vaat edilmez.

## Tamamlanma Ölçütleri

- Dört adayın özgün ve düzeltilmiş 32×32 görüntüleri incelenir; bulanık aday belirsiz işaretlenip yalnız o adayın grid parametresi değiştirilir. Seçim yeni AI işi oluşturmadan doğru görsel durumu onaya taşır.

## Kapsam Sınırları

- Adayın özgün Source'u saklanır; onay, ayrı özellik olarak verilir. Algoritma ve belirsiz grid eşikleri kesinleşmiş değildir.
