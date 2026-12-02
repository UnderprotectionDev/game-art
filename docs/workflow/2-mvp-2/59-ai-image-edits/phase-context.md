# Görseli Dönüştüren AI Düzenlemeleri

Mevcut görsel AI ile tuval genişletme, ışık değiştirme, metin düzenleme, büyütme ve onarım işlemlerinden geçirilerek yeni aday üretilir.

Bu yetenek MVP 2 kapsamındadır; MVP kabulü tamamlandıktan sonra ele alınır.

## Alt Fazlar

### Tuval Genişletme

Kullanıcı sahnenin mevcut kadrajını genişletmek istediğinde yeni kenar içeriği AI ile oluşturulur ve sonuç Candidate olarak korunur.

Görselin tuvali kenarlarına doğru tutarlı biçimde genişletilir.

### Işık Değiştirme

Orman sahnesi akşam ışığı gibi istenen yeni aydınlatmaya dönüştürülür; önceki onaylı görsel kullanıcı onayı olmadan değiştirilmez.

Sahne ışığı akşam ışığı gibi yeni bir ışığa çevrilir.

### Görseldeki Metni Düzenleme

Mevcut tabeladaki yazı değiştirilir veya başka dile çevrilir ve kullanıcı çıkan görseli inceler.

Tabeladaki yazı düzenlenir veya çevrilir.

### AI ile Büyütme

Eski çizim AI ile daha ayrıntılı/büyük yeni aday hâline gelir. Deterministik tam sayı ölçeklemeden farklıdır.

Eski bir çizim AI ile büyütülür.

### Onarım ve Gürültü Temizleme

Yıpranmış veya gürültülü çizimde AI onarım sonucu yeni aday olarak alınır ve kaynak korunur.

Görseldeki bozulma ve gürültü onarılır.

## Uygulama kuralları

Büyütmede başlangıç profili oran korumalı Lanczos ve kaynak alfa örneklemesidir. İsteğe bağlı yerel açık kaynak öğrenilmiş SR (Real-ESRGAN aday yöntem) renk detayı çıkarır; görüntüde görünmeyen detayın tahminidir. Kaynak alfa ayrı yeniden örneklenir, saydam RGB kenarları matte oluşturmadan hazırlanır. Klasik ve öğrenilmiş sonuçlar düşük güçte hibritle karşılaştırılır, gerektiğinde kaynak çözünürlüğüne indirilen farkın premultiplied RGB üzerine geri uygulanmasıyla kaynak sadakati iyileştirilir. Saf SR, hibrit ve klasik sonuçları aynı hedefte göster; kullanıcı seçer. Model, lisans, yürütme ve sürüm ürün kabulünde doğrulanır; model edinimi ile yerel inference ayrıdır, inference ayrı ücretli API gerektirmez. 2048×2048 ve 3840×2160 exact PNG, kaynak/türev ayrı; alfa ve oran korunur. Bilinen küçültülmüş gerçek örnekte referans MAE/kenar hatası ve gerçek hedefte kaynak roundtrip farkı ölçülür; daha büyük boyut native detay veya estetik garanti değildir. Pixel art integer ölçekleme ayrı.

## Tamamlanma Ölçütleri

- Örnek sahne genişletilir, ışık değiştirilir, tabela yazısı çevrilir, eski çizim büyütülür ve onarılır; her işlem yeni aday üretir ve özgün/önceki onaylı içerik korunur.

## Kapsam Sınırları

- Her işlem AI erişimine bağlıdır. Yerel deterministik büyütme ve koşullu maskeli düzenleme ayrı feature'dır; tam katmanlı editör değildir.
