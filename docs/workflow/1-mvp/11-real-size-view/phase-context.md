# Gerçek Boyut (1:1) Görünümü

Uygulama görselin piksel ölçüsünü okur ve bir görsel pikselini bir çizim yüzeyi pikseliyle gösterir; teslim PNG'leri gerçek ölçüleriyle yeniden açılır.

Bu yetenek MVP kapsamındadır; PRD 0 geçiş koşulları olumlu sonuçlanmadan geliştirilmez.

## Alt Fazlar

### Düzenlemede 1:1 Görünüm

Kullanıcı yakınlaştırma yaparken gerçek dosya ölçüsünü görebilir ve bir görsel pikseline karşılık bir çizim yüzeyi pikseline dönebilir.

Kullanıcı yakınlaştırıp 1:1'e döner ve okunan ölçüyü görür.

### Teslim PNG'sini Gerçek Ölçüsüyle Açma

Son PNG tekrar decode edilerek dosyadaki gerçek ölçü okunur; yalnız arayüzde seçilen hedef değerin gösterilmesi yeterli değildir.

Kabul örnekleri olarak kullanılan 32×32 ve 64×64 PNG dosyaları yeniden açılır ve gerçek ölçüleri gösterilir. Uygulamanın ürettiği iki teslim dosyasıyla aynı kontrol PNG dışa aktarımı sırasında tekrarlanır.

## Tamamlanma Ölçütleri

- Yakınlaştırmadan 1:1'e dönen kullanıcı gerçek kaynak ve hedef ölçülerini ayırt eder; 32×32 ve 64×64 PNG'ler yeniden açıldığında ölçüler doğru okunur. Retina ve ekran değişimi fiziksel cihazda sınanır.

## Kapsam Sınırları

- 1:1 görünüm büyütülmüş sanatsal önizleme ile aynı değildir. Kullanıcı etkileşimi ve navigasyon tasarımı henüz kararlaştırılmamıştır.
